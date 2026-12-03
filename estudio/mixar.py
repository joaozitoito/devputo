# Junta quadros + narração + efeitos (cues da composição) + trilha.
# Trilha: as 3 faixas phonk emendadas com crossfade (não fica um loop de 14 s), abaixa sozinha
# quando tem voz (sidechain) e some nos cues '_mudo' até o próximo soco.
# uso: python3 mixar.py quadros_dir narracao.wav cues.json total_s saida.mp4
import json, subprocess, sys
quadros, narr, cues, total, saida = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])), float(sys.argv[4]), sys.argv[5]
PUB = '/home/claude/devputo/public'
faixas = ['devputo_phonk1', 'devputo_phonk3', 'devputo_phonk2'] * 3
ins = ['-framerate', '30', '-i', f'{quadros}/q%05d.jpg', '-i', narr]
for f in faixas: ins += ['-i', f'{PUB}/musica/{f}.mp3']
n0 = 2 + len(faixas)
mudos = [c[0] for c in cues if c[1] == '_mudo']
vol_mudo = '*'.join(f'(1-between(t,{q:.2f},{q + 0.55:.2f}))' for q in mudos) or '1'
cadeia = '[2]'
filtros = ['[1]aresample=44100,volume=1.5,asplit=2[n][nsc]']
for i in range(1, len(faixas)):
    filtros.append(f'{cadeia}[{i + 2}]acrossfade=d=0.6{"" if i == len(faixas) - 1 else f"[x{i}]"}' + ('[trilha]' if i == len(faixas) - 1 else ''))
    cadeia = f'[x{i}]'
filtros.append(f"[trilha]aresample=44100,atrim=0:{total},volume=0.26,volume='{vol_mudo}':eval=frame,afade=t=out:st={total - 1.5}:d=1.5[m0]")
filtros.append('[m0][nsc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[m]')
rot = ['[n]', '[m]']
for i, (t, som, vol) in enumerate(c for c in cues if 0 <= c[0] < total and not c[1].startswith('_')):
    ins += ['-i', f'{PUB}/sons/{som}.wav']
    ms = int(t * 1000)
    filtros.append(f'[{n0 + i}]aresample=44100,volume={vol},adelay={ms}|{ms}[s{i}]')
    rot.append(f'[s{i}]')
filtros.append(''.join(rot) + f'amix=inputs={len(rot)}:normalize=0,atrim=0:{total},alimiter=limit=0.95[a]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', ';'.join(filtros), '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', str(total), saida], check=True)
print('ok', len(rot) - 2, 'efeitos,', len(mudos), 'cortes de trilha')
