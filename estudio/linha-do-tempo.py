# Linha do tempo de uma narração em tomada única: onde começa cada frase e cada palavra.
# As frases vêm do roteiro; os limites entre frases grudam na pausa mais próxima do áudio,
# e as palavras se espalham pelo tempo com voz (sem as pausas). Sem precisar de transcrição.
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


def linha(arq, frases):
    dur, pausas, voz = pausas_e_voz(arq)
    total_voz = sum(b - a for a, b in voz)

    def real(x):  # segundos de voz acumulada -> tempo real
        for a, b in voz:
            if x <= b - a: return a + x
            x -= b - a
        return voz[-1][1]

    pesos = [[len(re.sub(r'\W', '', w)) + 2 for w in f.split()] for f in frases]
    tot = sum(map(sum, pesos))
    # 1) estimativa proporcional de onde cada frase começa (em tempo de voz)
    bordas, acc = [], 0.0
    for p in pesos:
        bordas.append(acc); acc += total_voz * sum(p) / tot
    bordas.append(total_voz)
    # 2) cada borda interna gruda no fim da pausa mais próxima (até 0,9 s de distância)
    reais = [voz[0][0]] + [real(b) for b in bordas[1:-1]] + [voz[-1][1]]
    usadas = set()
    for i in range(1, len(reais) - 1):
        perto = sorted((abs(b - reais[i]), j) for j, (a, b) in enumerate(pausas) if j not in usadas and b > reais[i - 1])
        if perto and perto[0][0] < 0.9:
            usadas.add(perto[0][1]); reais[i] = pausas[perto[0][1]][1]
    # 3) palavras proporcionais dentro de cada frase, pulando pausas internas
    saida = []
    for i, f in enumerate(frases):
        a, b = reais[i], reais[i + 1]
        trechos = [(max(a, x), min(b, y)) for x, y in voz if y > a and x < b]
        vt = sum(y - x for x, y in trechos) or (b - a)
        def r(x):
            for p, q in trechos:
                if x <= q - p: return p + x
                x -= q - p
            return b
        ws, pw, t, pal = f.split(), pesos[i], 0.0, []
        for w, p in zip(ws, pw):
            d = vt * p / sum(pw)
            pal.append({'w': w, 'ini': round(r(t), 3), 'fim': round(r(t + d - 1e-6), 3)}); t += d
        fim_fala = trechos[-1][1] if trechos else b
        saida.append({'texto': f, 'ini': pal[0]['ini'], 'fim': round(fim_fala, 3), 'palavras': pal})
    return {'total': round(dur, 3), 'frases': saida}


if __name__ == '__main__':
    arq, frases, out = sys.argv[1], json.load(open(sys.argv[2], encoding='utf8')), sys.argv[3]
    l = linha(arq, frases)
    assert len(l['frases']) == len(frases)
    assert all(l['frases'][i]['ini'] <= l['frases'][i + 1]['ini'] for i in range(len(frases) - 1)), 'frases fora de ordem'
    json.dump(l, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(len(frases), 'frases,', l['total'], 's')
