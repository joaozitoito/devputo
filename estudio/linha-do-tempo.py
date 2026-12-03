# Linha do tempo de uma narração em tomada única: onde começa cada frase e cada palavra.
# As frases vêm do roteiro; cada fim de frase (e cada vírgula/interrogação) cai numa pausa real do áudio,
# escolhida por programação dinâmica pelo nº de sílabas. Palavras se espalham pelo tempo com voz. Sem transcrição.
# uso: python linha-do-tempo.py narracao.mp3 frases.json saida.json
import json, re, subprocess, sys


def pausas_e_voz(arq):
    log = subprocess.run(['ffmpeg', '-i', arq, '-af', 'silencedetect=n=-38dB:d=0.12', '-f', 'null', '-'], capture_output=True, text=True).stderr
    dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arq], capture_output=True, text=True).stdout)
    ini = [float(x) for x in re.findall(r'silence_start: ([-\d.]+)', log)]
    fim = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
    pausas = [(max(0.0, a), b) for a, b in zip(ini, fim + [dur])]
    voz, t = [], 0.0
    for a, b in pausas:
        if a > t: voz.append((t, a))
        t = b
    if dur > t: voz.append((t, dur))
    return dur, pausas, voz


def silabas(w):
    return max(1, len(re.findall(r'[aeiouáéíóúâêôãõàyü]+', w.lower())))


def voz_entre(voz, a, b):
    return sum(max(0.0, min(b, y) - max(a, x)) for x, y in voz)


def alinha(pesos, a, b, pausas, voz):
    """Escolhe, entre as pausas dentro de (a, b), as len(pesos)-1 que melhor separam as unidades
    (tempo de voz de cada unidade ~ proporcional ao peso). Devolve as bordas [a, ..., b].
    Voz sintética sempre pausa no ponto final/vírgula, então a borda cai num silêncio de verdade."""
    n = len(pesos)
    if n == 1: return [a, b], []
    cand = [(x, y) for x, y in pausas if x > a + 0.05 and y < b - 0.05]
    if len(cand) < n - 1: return None
    taxa = voz_entre(voz, a, b) / sum(pesos)
    def custo(i, ini, fim, pausa):
        e = taxa * pesos[i]; v = voz_entre(voz, ini, fim)
        c = ((v - e) / (e + 0.4)) ** 2
        if pausa is not None: c += 0.4 * max(0.0, 0.3 - (pausa[1] - pausa[0]))  # pausa curta = provável vírgula
        return c
    INF = float('inf')
    # dp[i][j] = menor custo com a unidade i terminando na pausa j
    dp = [[INF] * len(cand) for _ in range(n - 1)]; de = [[-1] * len(cand) for _ in range(n - 1)]
    for j, p in enumerate(cand): dp[0][j] = custo(0, a, p[0], p)
    for i in range(1, n - 1):
        for j, p in enumerate(cand):
            for q in range(j):
                if dp[i - 1][q] == INF: continue
                c = dp[i - 1][q] + custo(i, cand[q][1], p[0], p)
                if c < dp[i][j]: dp[i][j], de[i][j] = c, q
    melhor, jf = INF, -1
    for j, p in enumerate(cand):
        if dp[n - 2][j] < INF:
            c = dp[n - 2][j] + custo(n - 1, p[1], b, None)
            if c < melhor: melhor, jf = c, j
    if jf < 0: return None
    esc, i, j = [], n - 2, jf
    while i >= 0: esc.append(cand[j]); j = de[i][j]; i -= 1
    esc.reverse()
    return [a] + [y for x, y in esc] + [b], [x for x, y in esc]


def linha(arq, frases):
    dur, pausas, voz = pausas_e_voz(arq)
    pesos = [[silabas(w) + 0.3 for w in f.split()] for f in frases]
    r = alinha([sum(p) for p in pesos], voz[0][0], voz[-1][1], pausas, voz)
    assert r, 'pausas de menos no áudio pra separar as frases'
    inis, fins = r[0], r[1] + [voz[-1][1]]
    saida = []
    for i, f in enumerate(frases):
        a, b = inis[i], fins[i]
        ws, pw = f.split(), pesos[i]
        # pedaços entre pontuação (vírgula, ?, :) também grudam nas pausas internas, se houver
        grupos, g = [], []
        for k, w in enumerate(ws):
            g.append(k)
            if re.search(r'[,?:;!.]$', w) and k < len(ws) - 1: grupos.append(g); g = []
        grupos.append(g)
        rg = alinha([sum(pw[k] for k in g) for g in grupos], a, b, pausas, voz)
        if rg: gi, gf = rg[0], rg[1] + [b]
        else: grupos, gi, gf = [list(range(len(ws)))], [a], [b]  # menos pausas que pontuação: proporcional
        pal = []
        for gk, g in enumerate(grupos):
            ga, gb = gi[gk], gf[gk]
            trechos = [(max(ga, x), min(gb, y)) for x, y in voz if y > ga and x < gb]
            vt = sum(y - x for x, y in trechos) or (gb - ga)
            def real(x):
                for p, q in trechos:
                    if x <= q - p: return p + x
                    x -= q - p
                return gb
            t, tot = 0.0, sum(pw[k] for k in g)
            for k in g:
                d = vt * pw[k] / tot
                pal.append({'w': ws[k], 'ini': round(real(t), 3), 'fim': round(real(t + d - 1e-6), 3)}); t += d
        saida.append({'texto': f, 'ini': pal[0]['ini'], 'fim': round(b, 3), 'palavras': pal})
    return {'total': round(dur, 3), 'frases': saida}


if __name__ == '__main__':
    arq, frases, out = sys.argv[1], json.load(open(sys.argv[2], encoding='utf8')), sys.argv[3]
    l = linha(arq, frases)
    assert len(l['frases']) == len(frases)
    assert all(l['frases'][i]['ini'] <= l['frases'][i + 1]['ini'] for i in range(len(frases) - 1)), 'frases fora de ordem'
    json.dump(l, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(len(frases), 'frases,', l['total'], 's')
