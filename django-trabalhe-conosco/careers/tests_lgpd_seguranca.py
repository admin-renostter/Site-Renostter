"""Carreiras — exclusão LGPD do currículo, IP do cliente atrás do Cloudflare e respostas do ERP."""
from io import StringIO
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.core.management import call_command
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from django.utils.http import content_disposition_header

from careers import tasks, views
from careers.models import Application
from careers.services import erp_client as E
from careers.services.storage import DownloadedFile

CACHE_TESTE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "lgpd-seguranca"}}


def candidatura(**extra):
    dados = dict(name="Ana", email="ana@teste.com", phone="11999999999", message="oi", erp_vaga_id="vag_a",
                 erp_vaga_titulo="Tecnico", resume_storage_key="curriculos/vaga-vag_a/2027/01/abc.pdf",
                 resume_original_name="cv.pdf")
    dados.update(extra)
    return Application.objects.create(**dados)


class ApagarCopiaLocalTests(TestCase):
    """Depois da entrega ao ERP o site não guarda cópia; se o storage falhar, a chave não pode se perder."""

    @patch("careers.services.storage.delete_resume_from_supabase")
    def test_apaga_tudo_quando_o_storage_responde(self, apagar):
        app = candidatura()
        tasks._apagar_copia_local(app, "entregue_ao_erp")
        apagar.assert_called_once_with("curriculos/vaga-vag_a/2027/01/abc.pdf")
        app.refresh_from_db()
        self.assertEqual(app.resume_storage_key, "")
        self.assertIsNotNone(app.resume_deleted_at)
        self.assertIsNotNone(app.deleted_at)
        self.assertEqual(app.email, f"deleted+{app.pk}@lgpd.local")

    @patch("careers.services.storage.delete_resume_from_supabase", side_effect=RuntimeError("storage fora"))
    def test_mantem_a_chave_quando_o_storage_falha(self, _):
        app = candidatura()
        with self.assertLogs("careers.tasks", level="ERROR"):
            tasks._apagar_copia_local(app, "entregue_ao_erp")
        app.refresh_from_db()
        # os dados pessoais saem mesmo assim...
        self.assertIsNotNone(app.deleted_at)
        self.assertEqual(app.name, f"Candidatura #{app.pk}")
        self.assertEqual(app.phone, "")
        self.assertEqual(app.message, "")
        # ...mas a chave continua, para o arquivo poder ser apagado depois
        self.assertEqual(app.resume_storage_key, "curriculos/vaga-vag_a/2027/01/abc.pdf")
        self.assertIsNone(app.resume_deleted_at)

    @patch("careers.services.storage.delete_resume_from_supabase")
    def test_sem_chave_nao_chama_o_storage(self, apagar):
        app = candidatura(resume_storage_key="")
        tasks._apagar_copia_local(app, "vaga_fechada")
        apagar.assert_not_called()
        app.refresh_from_db()
        self.assertIsNotNone(app.resume_deleted_at)


class PurgeCurriculosPendentesTests(TestCase):
    def comando(self, *args):
        saida, erro = StringIO(), StringIO()
        call_command("purge_expired_applications", *args, stdout=saida, stderr=erro)
        return saida.getvalue(), erro.getvalue()

    def anonimizada_com_chave(self):
        return candidatura(deleted_at=timezone.now(), deletion_reason="entregue_ao_erp")

    @patch("careers.management.commands.purge_expired_applications.delete_resume_from_supabase")
    def test_apaga_do_storage_o_que_sobrou(self, apagar):
        app = self.anonimizada_com_chave()
        saida, _ = self.comando()
        apagar.assert_called_once_with("curriculos/vaga-vag_a/2027/01/abc.pdf")
        app.refresh_from_db()
        self.assertEqual(app.resume_storage_key, "")
        self.assertIsNotNone(app.resume_deleted_at)
        self.assertIn("1 curriculo(s) pendente(s) removido(s)", saida)

    @patch("careers.management.commands.purge_expired_applications.delete_resume_from_supabase", side_effect=RuntimeError("fora"))
    def test_falha_mantem_a_chave_para_a_proxima_execucao(self, _):
        app = self.anonimizada_com_chave()
        _, erro = self.comando()
        app.refresh_from_db()
        self.assertEqual(app.resume_storage_key, "curriculos/vaga-vag_a/2027/01/abc.pdf")
        self.assertIn(f"#{app.pk}", erro)

    @patch("careers.management.commands.purge_expired_applications.delete_resume_from_supabase")
    def test_dry_run_nao_apaga_nada(self, apagar):
        app = self.anonimizada_com_chave()
        saida, _ = self.comando("--dry-run")
        apagar.assert_not_called()
        app.refresh_from_db()
        self.assertNotEqual(app.resume_storage_key, "")
        self.assertIn("ainda no storage", saida)

    @patch("careers.management.commands.purge_expired_applications.delete_resume_from_supabase")
    def test_candidatura_sem_chave_ou_nao_anonimizada_e_ignorada(self, apagar):
        candidatura(resume_storage_key="", deleted_at=timezone.now())
        candidatura(deleted_at=None, retention_until=timezone.now() + timezone.timedelta(days=5))
        self.comando()
        apagar.assert_not_called()


@override_settings(CACHES=CACHE_TESTE)
class IpDoClienteTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.rf = RequestFactory()

    def test_prefere_o_ip_do_cloudflare(self):
        r = self.rf.get("/", HTTP_CF_CONNECTING_IP="203.0.113.7", HTTP_X_FORWARDED_FOR="1.1.1.1, 203.0.113.7")
        self.assertEqual(views._client_ip(r), "203.0.113.7")

    def test_sem_cloudflare_mantem_o_comportamento_anterior(self):
        self.assertEqual(views._client_ip(self.rf.get("/", HTTP_X_FORWARDED_FOR="198.51.100.2, 10.0.0.1")), "198.51.100.2")
        self.assertEqual(views._client_ip(self.rf.get("/", REMOTE_ADDR="192.0.2.9")), "192.0.2.9")

    def test_limite_por_ip_nao_e_burlado_trocando_o_x_forwarded_for(self):
        for i in range(5):
            r = self.rf.post("/", HTTP_CF_CONNECTING_IP="203.0.113.7", HTTP_X_FORWARDED_FOR=f"10.0.0.{i}")
            self.assertFalse(views._is_rate_limited(r, "candidate", limit=5, window_seconds=3600))
        forjado = self.rf.post("/", HTTP_CF_CONNECTING_IP="203.0.113.7", HTTP_X_FORWARDED_FOR="10.9.9.9")
        self.assertTrue(views._is_rate_limited(forjado, "candidate", limit=5, window_seconds=3600))


class CabecalhoDeDownloadTests(SimpleTestCase):
    @patch("careers.views.download_resume_from_supabase", return_value=DownloadedFile(content=b"%PDF-1.4", content_type="application/pdf"))
    def test_nome_com_aspas_gera_cabecalho_valido(self, _):
        app = Application(resume_original_name='cv "final".pdf')
        resposta = views._serve_supabase_resume(app, "curriculos/x.pdf")
        self.assertEqual(resposta["Content-Disposition"], content_disposition_header(True, 'cv "final".pdf'))
        self.assertIn('\\"final\\"', resposta["Content-Disposition"])

    @patch("careers.views.download_resume_from_supabase", return_value=DownloadedFile(content=b"%PDF-1.4", content_type="application/pdf"))
    def test_nome_com_acento_vira_filename_codificado(self, _):
        app = Application(resume_original_name="currículo João.pdf")
        resposta = views._serve_supabase_resume(app, "curriculos/x.pdf")
        self.assertIn("filename*=utf-8''", resposta["Content-Disposition"])


class RespostaDoErpTests(SimpleTestCase):
    def setUp(self):
        self.c = E.ErpClient("http://erp:3000", "a" * 64)

    def resposta(self, status, body):
        r = MagicMock()
        r.status_code = status
        r.json.return_value = body
        return r

    @patch("careers.services.erp_client.requests.request")
    def test_json_que_nao_e_objeto_em_erro_vira_erp_erro(self, req):
        req.return_value = self.resposta(400, ["erro", "em lista"])
        with self.assertRaises(E.ErpErro) as ctx:
            self.c._json("GET", "/api/rh/integracao/vagas")
        self.assertEqual((ctx.exception.status, ctx.exception.code), (400, "ERP_ERRO"))

    @patch("careers.services.erp_client.requests.request")
    def test_json_que_nao_e_objeto_em_5xx_vira_indisponivel(self, req):
        req.return_value = self.resposta(502, "Bad Gateway")
        with self.assertRaises(E.ErpIndisponivel):
            self.c._json("GET", "/api/rh/integracao/vagas")

    @patch("careers.services.erp_client.requests.request")
    def test_envio_de_candidatura_espera_mais_que_uma_consulta(self, req):
        req.return_value = self.resposta(201, {"success": True, "data": {"id": "cand_1"}})
        self.assertEqual(self.c.enviar_candidatura({"nome": "Ana"}, b"%PDF", "cv.pdf", "chave-1"), "cand_1")
        self.assertEqual(req.call_args.kwargs["timeout"], E.ENVIO_CURRICULO_SEGUNDOS)
        req.reset_mock()
        req.return_value = self.resposta(200, {"success": True, "data": []})
        self.c.vagas_publicas()
        self.assertEqual(req.call_args.kwargs["timeout"], 5)
