# Junta quadros + narração + efeitos (cues da composição) + trilha.
# Trilha: vem pronta do trilha.py (faixas emendadas, cortes e pulso); aqui abaixa sob a voz (sidechain).


# uso: python3 mixar.py quadros_dir narracao.wav cues.json total_s saida.mp4 trilha.wav
import json, subprocess, sys
quadros, narr, cues, total, saida = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3])), float(sys.argv[4]), sys.argv[5]
PUB = '/home/claude/devputo/public'
# a trilha já vem pronta (trilha.py: faixas emendadas + cortes), aqui só abaixa sob a voz
ins = ['-framerate', '30', '-i', f'{quadros}/q%05d.jpg', '-i', narr, '-i', sys.argv[6]]
n0 = 3
filtros = ['[1]aresample=44100,volume=1.5,asplit=2[n][nsc]', '[2]aresample=44100,volume=0.34[m0]', '[m0][nsc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[m]']
rot = ['[n]', '[m]']
for i, (t, som, vol) in enumerate(c for c in cues if 0 <= c[0] < total and not c[1].startswith('_')):
    ins += ['-i', f'{PUB}/sons/{som}.wav']
    ms = int(t * 1000)
    filtros.append(f'[{n0 + i}]aresample=44100,volume={vol},adelay={ms}|{ms}[s{i}]')
    rot.append(f'[s{i}]')
filtros.append(''.join(rot) + f'amix=inputs={len(rot)}:normalize=0,atrim=0:{total},alimiter=limit=0.95[a]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', ';'.join(filtros), '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', str(total), saida], check=True)
print('ok', len(rot) - 2, 'efeitos')
