# Copyright (C) 2026 Dev Maniac's
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Uma leitura explícita dos sinais públicos do GitHub para a ponta atual do PR."""
import http.client
import json
import re
import threading
import time
import urllib.error
import urllib.request

PR = re.compile(r"https://github\.com/([a-z0-9][a-z0-9-]{0,38})/([a-z0-9_.-]{1,100})/pull/([1-9][0-9]{0,9})/?", re.I | re.A)
SHA = re.compile(r"[a-f0-9]{40}")
ORIGEM = "https://api.github.com"
TETO = 2 * 1024 * 1024
VAGAS = threading.BoundedSemaphore(2)


def canonica(url):
    p = PR.fullmatch(url.strip()) if isinstance(url, str) and len(url) <= 220 else None
    if p is None or p[2] in (".", ".."):
        raise ValueError("informe a URL de um PR público no GitHub")
    return f"https://github.com/{p[1].lower()}/{p[2].lower()}/pull/{p[3]}"


class _SemRedirecionar(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _ler(rota, prazo):
    # Nunca use URLs, redirecionamentos, proxies do ambiente ou tokens enviados pelo usuário.
    req = urllib.request.Request(ORIGEM + rota, headers={"Accept": "application/vnd.github+json",
                                 "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Firmopolis-Farol",
                                 "Cache-Control": "no-cache"})
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}), _SemRedirecionar())
    resta = prazo - time.monotonic()
    if resta <= 0:
        raise TimeoutError()
    with op.open(req, timeout=min(2.5, resta)) as r:
        corpo = bytearray()
        while len(corpo) <= TETO:
            if time.monotonic() >= prazo:
                raise TimeoutError()
            parte = r.read1(min(32768, TETO + 1 - len(corpo)))
            if not parte:
                return json.loads(corpo)
            corpo.extend(parte)
    raise ValueError("resposta grande demais")


def _lista(dados, chave):
    itens = dados[chave]
    total = dados["total_count"]
    if not isinstance(itens, list) or type(total) is not int or total != len(itens) or total > 100:
        raise ValueError("leitura incompleta")
    return itens


def _head(pr, numero):
    sha = pr["head"]["sha"]
    if pr["number"] != numero or pr["base"]["repo"]["private"] is not False or not isinstance(sha, str) or not SHA.fullmatch(sha):
        raise ValueError("PR público sem commit verificável")
    return sha


def _estado(item, sha):
    if item["head_sha"] != sha:
        raise ValueError("retorno de outro commit")
    status, conclusao = item["status"], item.get("conclusion")
    if status in ("queued", "requested", "waiting", "pending", "in_progress") and conclusao in (None, ""):
        return "pendente"
    if status == "completed":
        if conclusao == "action_required":
            # A conclusão não identifica aprovação, regra ou pessoa responsável.
            return "acao_necessaria"
        if conclusao == "success":
            return "passou"
        if conclusao in ("failure", "cancelled", "timed_out", "stale", "startup_failure"):
            return "falhou"
        if conclusao in ("neutral", "skipped"):
            return "ignorada"
    raise ValueError("resultado não reconhecido")


def _checks(itens, sha):
    distintos, sem_id = {}, []
    for item in itens:
        estado = _estado(item, sha)
        if "id" not in item:
            sem_id.append(estado)
            continue
        chave = item["id"]
        if type(chave) is not int or chave <= 0:
            raise ValueError("check sem identidade válida")
        registro = (item["status"], item.get("conclusion"), estado)
        if distintos.setdefault(chave, registro) != registro:
            raise ValueError("estados divergentes para o mesmo check")
    return sem_id + [e for _, _, e in distintos.values()]


def _acoes(workflows, sha):
    recentes, tentativas = {}, {}
    for item in workflows:
        if item["head_sha"] != sha:
            raise ValueError("retorno de outro commit")
        if item["event"] != "pull_request":
            continue
        estado = _estado(item, sha)
        chave = item["workflow_id"]
        ordem = item["run_number"], item["run_attempt"], item["id"]
        if any(type(n) is not int or n <= 0 for n in (chave, *ordem)):
            raise ValueError("tentativa sem identidade válida")
        identificador = (ordem[2], ordem[1])  # id da execução + número da tentativa
        registro = (chave, ordem[0], item["status"], item.get("conclusion"))
        if tentativas.setdefault(identificador, registro) != registro:
            raise ValueError("estados divergentes para a mesma tentativa")
        if chave not in recentes or ordem > recentes[chave][0]:
            recentes[chave] = ordem, estado
    return [e for _, e in recentes.values()]


def verificar(url, *, get=_ler):
    """Sem guardar título, conteúdo de checks ou qualquer resultado de outra consulta."""
    url = canonica(url)
    p = PR.fullmatch(url)
    repo, numero = f"/repos/{p[1]}/{p[2]}", int(p[3])
    rota = f"{repo}/pulls/{numero}"
    if not VAGAS.acquire(blocking=False):
        return {"estado": "indisponivel", "motivo": "ocupado"}
    try:
        prazo = time.monotonic() + 8
        sha = _head(get(rota, prazo), numero)
        commit = f"{repo}/commits/{sha}"
        checks = _checks(_lista(get(commit + "/check-runs?filter=latest&per_page=100", prazo), "check_runs"), sha)
        status = get(commit + "/status?per_page=100", prazo)
        if status["sha"] != sha:
            raise ValueError("status de outro commit")
        mapa = {"success": "passou", "failure": "falhou", "error": "falhou", "pending": "pendente"}
        estados = [mapa[s["state"]] for s in _lista(status, "statuses")]
        actions = get(f"{repo}/actions/runs?event=pull_request&head_sha={sha}&per_page=100", prazo)
        acoes = _acoes(_lista(actions, "workflow_runs"), sha)
        final = _head(get(rota, prazo), numero)
        if final != sha:
            return {"estado": "indisponivel", "motivo": "head_mudou", "sha": final}
        vistos = set(checks + estados + acoes)
        sinais = [e for e in ("falhou", "acao_necessaria", "pendente", "passou") if e in vistos]
        # As fontes podem representar a mesma execução. Não há contagem combinada de jobs.
        return {"estado": sinais[0] if sinais else "sem_checks", "sha": sha, "sinais": sinais,
                "fontes": {"checks": len(checks), "status": len(estados), "actions": len(acoes)}}
    except urllib.error.HTTPError as err:
        try:
            limite = err.code == 429 or (err.code == 403 and err.headers and (
                err.headers.get("X-RateLimit-Remaining") == "0" or err.headers.get("Retry-After")))
            return {"estado": "indisponivel", "motivo": "limite" if limite else "github"}
        finally:
            err.close()
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RecursionError, http.client.HTTPException):
        return {"estado": "indisponivel", "motivo": "github"}
    finally:
        VAGAS.release()
