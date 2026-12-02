"""Fala uma frase com a voz do devputo, pra testar pronúncia (o painel usa na aba "voz").

Uso: py estudio/falar.py "texto" [emocao]   →  gera out/teste-voz.mp3
"""
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import voz  # noqa: E402


async def main():
    texto = sys.argv[1]
    emocao = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] in voz.PROSODIA_EDGE else "puto"
    cfg = json.loads((voz.RAIZ / "estudio.config.json").read_text(encoding="utf-8"))
    falado = voz.texto_para_falar(voz.tokenizar(texto))
    destino = voz.RAIZ / "out" / "teste-voz.mp3"
    destino.parent.mkdir(parents=True, exist_ok=True)
    await voz.narrar_edge(falado, emocao, cfg.get("voz", "pt-BR-AntonioNeural"), cfg.get("velocidade", "+8%"), destino)
    print(f"FALADO:{falado}")


if __name__ == "__main__":
    asyncio.run(main())
