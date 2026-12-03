// ESQUETE 3D v3: historinha de dev com elenco low poly, diretor automático e efeitos.
// Lê public/render/<id>/esquete.json (montado pelo estudio/esquete-video.mjs a partir do roteiro
// e dos áudios). O DIRETOR decide os planos sozinho:
//   - corta pro rosto de quem fala um instante antes da voz (alternando close e plano médio);
//   - plano de reação em silêncio quando a fala pede ("reacao");
//   - empurra a câmera devagar, dá um soco de zoom na palavra gritada e treme no impacto.
// Por cima: insertos (notificação, checklist, contador, terminal, carimbo), emoji em cima da
// cabeça, legenda palavra a palavra, SFX em cada corte e música que abaixa quando alguém fala.
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { loadFont } from '@remotion/google-fonts/Anton';
import { C, CEU, Caixa, aleatorio, OUTRO_LADO, Cenario, PonteRuim, PonteBoa, Camera, Robo, Polvo, Luzes } from './Teste3D.jsx';
import { Boneco, emocaoDaFala } from './Elenco3D.jsx';
import { Escritorio3D, LuzesEscritorio, MONITOR, MESA_Z } from './Escritorio3D.jsx';
import { Inserto, sonsDoInserto } from './Insertos.jsx';

const { fontFamily: ANTON } = loadFont();
const FOV = 50;
const HUMANO = (q) => !['codex', 'claude'].includes(q);
const COR_NOME = { dev: '#ffffff', codex: '#8ff3ff', claude: '#ffb37a', chefe: '#c9d6ff', colega: '#8be0b0', cliente: '#ffb199', professor: '#e6d3a3', estagiario: '#ffe27a', mae: '#ffaad4' };

// ---------- a obra da clareira (Codex x Claude construindo a mesma coisa) ----------
const Z_OBRA = -4, X_OBRA = -0.3;
const CORES_BLOCO = ['#d96b4a', '#e8b04a', '#5aa36b', '#4a7bd9', '#9a6bd9', '#e8e0d0'];
function ObraCodex({ t, nasce, cai }) {
  const r = useMemo(() => aleatorio(11), []);
  const blocos = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ dx: (r() - 0.5) * 0.5, giro: (r() - 0.5) * 0.6, cor: CORES_BLOCO[i % 6], vx: (r() - 0.5) * 4, vz: (r() - 0.2) * 3, gira: (r() - 0.5) * 8 })), []);
  if (nasce == null || t < nasce) return null;
  return blocos.map((b, i) => {
    const aparece = nasce + i * 0.06;
    if (t < aparece) return null;
    const escala = Math.min(1, (t - aparece) / 0.08);
    const y0 = 0.35 + i * 0.62;
    const tq = cai != null ? t - (cai + i * 0.04) : -1;
    const y = tq > 0 ? Math.max(0.3, y0 + 2 * tq - 0.5 * 14 * tq * tq) : y0;
    const x = X_OBRA + b.dx + (tq > 0 ? b.vx * Math.min(tq, 0.9) : 0);
    const z = Z_OBRA + (tq > 0 ? b.vz * Math.min(tq, 0.9) : 0);
    const rot = tq > 0 ? Math.min(tq, 0.9) * b.gira : 0;
    return <Caixa key={i} t={[1.1 - (i % 3) * 0.15, 0.6, 1.0]} p={[x, y, z]} r={[rot, b.giro + rot, b.giro * 0.6 + rot]} s={[escala, escala, escala]} cor={b.cor} />;
  });
}
function ObraClaude({ t, nasce, dura }) {
  if (nasce == null || t < nasce) return null;
  const pronta = (t - nasce) / dura;
  const n = Math.min(8, Math.floor(pronta * 8) + 1);
  return (
    <group position={[X_OBRA, 0, Z_OBRA]}>
      {Array.from({ length: n }, (_, i) => <Caixa key={i} t={[1.3 - i * 0.07, 0.5, 1.2 - i * 0.07]} p={[0, 0.27 + i * 0.52, 0]} cor={CORES_BLOCO[i % 6]} />)}
      {pronta >= 1.05 && <pointLight position={[0, 3, 1.2]} intensity={14} distance={7} decay={2} color="#ffcf8a" />}
    </group>
  );
}

// ---------- cena MOTION: fundo 2D + mascote pequeno de quem fala (o conteúdo vem do inserto) ----------
export function Mascote({ quem, t, falando }) {
  const pula = falando ? Math.abs(Math.sin(t * 9)) * 14 : Math.sin(t * 2) * 4;
  const px = (x, y, w, h, c) => <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, background: c }} />;
  if (quem === 'claude') return (
    <div style={{ position: 'relative', width: 180, height: 170, transform: `translateY(${-pula}px)` }}>
      {px(20, 0, 140, 110, '#e8893a')}{px(0, 30, 180, 70, '#e8893a')}
      {px(45, 35, 30, 34, '#fff')}{px(105, 35, 30, 34, '#fff')}{px(55, 47, 18, 20, '#111')}{px(115, 47, 18, 20, '#111')}
      {px(70, 80, 40, falando && Math.sin(t * 18) > 0 ? 16 : 6, '#5a1a0a')}
      {[10, 50, 90, 130].map((x, i) => px(x, 110, 30, 40 + Math.sin(t * 6 + i) * 8, '#d0702a'))}
    </div>
  );
  if (quem === 'codex') return (
    <div style={{ position: 'relative', width: 170, height: 170, transform: `translateY(${-pula}px)` }}>
      {px(20, 10, 130, 110, '#5fb8ff')}{px(80, -20, 10, 30, '#9fd8ff')}{px(40, 40, 30, 30, '#111')}{px(100, 40, 30, 30, '#111')}
      {px(55, 90, 60, falando && Math.sin(t * 18) > 0 ? 14 : 6, '#123')}{px(45, 120, 80, 40, '#3a8fd8')}
    </div>
  );
  return (
    <div style={{ position: 'relative', width: 170, height: 190, transform: `translateY(${-pula}px)` }}>
      {px(15, 0, 140, 130, '#2b2b35')}{px(35, 30, 100, 80, '#d9a57a')}{px(35, 45, 100, 26, '#111')}
      {px(65, 85, 40, falando && Math.sin(t * 18) > 0 ? 14 : 5, '#5a1a0a')}{px(0, 120, 170, 70, '#2b2b35')}
    </div>
  );
}
function CenaMotion({ quem, k, t, falando }) {
  const entra = Math.min(1, k / 0.06);
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 35%, #34245a, #1a1230 75%)', opacity: entra, transform: `scale(${1.08 - 0.08 * entra})` }}>
      <AbsoluteFill style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.07) 2px, transparent 2px)', backgroundSize: '56px 56px', backgroundPosition: `${t * 12}px ${t * 6}px` }} />
      <div style={{ position: 'absolute', top: 1060, width: '100%', display: 'flex', justifyContent: 'center' }}>
        <div style={{ transform: `scale(${0.6 + 0.4 * Math.min(1, k / 0.2)})` }}><Mascote quem={quem} t={t} falando={falando} /></div>
      </div>
    </AbsoluteFill>
  );
}

// ---------- matemática de câmera ----------
const v3 = (a) => new THREE.Vector3(...a);
const somar = (...vs) => vs.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0]);
const vezes = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const frente = (yaw) => [Math.sin(yaw), 0, Math.cos(yaw)];
const direita = (yaw) => [Math.cos(yaw), 0, -Math.sin(yaw)];
const yawPara = (de, para) => Math.atan2(para[0] - de[0], para[2] - de[2]);
// projeta um ponto 3D na tela (pra pôr o emoji em cima da cabeça certa)
function naTela(ponto, pos, alvo, w, h) {
  const cam = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 200);
  cam.position.set(...pos);
  cam.lookAt(...alvo);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const v = v3(ponto).project(cam);
  if (v.z > 1) return null;
  return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
}

// ---------- o diretor: a lista de planos ----------
// ---------- montagem v2: o corte obedece o áudio ----------
// · o plano de quem fala entra 0,05 s antes da voz e SAI 0,12 s depois que a voz acaba
// · buraco maior que 0,3 s entre falas vira plano de reação (quem ouviu) ou geral
// · fala comprida (> 2,8 s) ganha um segundo plano no meio, numa pausa entre palavras
// · cada plano tem um movimento próprio (empurra, arco, recua, deriva) e entra com chicote quando troca de pessoa
const ENTRA = 0.05, SAI = 0.12, BURACO = 0.3;
const MOVS = ['empurra', 'arco', 'recua', 'empurra', 'deriva', 'arco'];
function montarPlanos(falas) {
  const planos = [];
  const vezes = {};
  let nMov = 0, nTroca = 0;
  const mov = () => MOVS[nMov++ % MOVS.length];
  falas.forEach((f, i) => {
    const prox = falas[i + 1];
    const ouvinte = (prox && prox.quem !== f.quem ? prox.quem : null) ?? (falas[i - 1]?.quem !== f.quem ? falas[i - 1]?.quem : null);
    const n = (vezes[f.quem] = (vezes[f.quem] ?? 0) + 1);
    let tipo = f.camera ?? (i === 0 ? 'geral' : null);
    if (tipo?.startsWith('close_')) tipo = null;
    if (!tipo) tipo = n % 2 === 0 && HUMANO(f.quem) ? 'medio' : 'close';
    const ini = i === 0 ? 0 : f.inicio - ENTRA;
    const fim = f.inicio + f.duracao + SAI;
    // fala comprida: corta no meio, na maior pausa entre palavras perto da metade
    const cortes = [ini];
    if (f.duracao > 2.8 && f.palavras?.length > 4) {
      const meio = f.duracao / 2;
      let melhor = null;
      f.palavras.forEach((p, k) => {
        const q = f.palavras[k + 1];
        if (!q) return;
        const folga = q.ini - p.fim, dist = Math.abs(p.fim - meio);
        if (dist < f.duracao * 0.3 && (!melhor || folga - dist * 0.2 > melhor.score)) melhor = { score: folga - dist * 0.2, t: f.inicio + (p.fim + q.ini) / 2 };
      });
      if (melhor) cortes.push(melhor.t);
    }
    cortes.forEach((de, k) => {
      const t2 = k === 0 ? tipo : (tipo === 'close' && HUMANO(f.quem) ? 'medio' : 'close');
      const troca = k === 0 && i > 0 && falas[i - 1].quem !== f.quem;
      const grito = /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}/.test(String(f.texto).replace(/\{[^}]*\}/g, ''));
      planos.push({ de, tipo: t2, quem: f.quem, ouvinte, lado: (n + k) % 2 ? 1 : -1, fala: i, mov: mov(), chicote: troca && (grito || (nTroca++ % 3 === 0)) });
    });
    // reação pedida no roteiro (no meio da fala de alguém)
    // (se o roteiro marcou a reação pra depois da voz acabar, ela entra no fim da voz, não depois)
    const reacaoDe = f.reacao && f.reacao_de != null ? Math.min(f.reacao_de, fim) : null;
    if (reacaoDe != null) planos.push({ de: reacaoDe, tipo: 'close', quem: f.reacao, ouvinte: f.quem, lado: 1, fala: i, reacao: true, mov: 'empurra' });
    // depois que a voz acaba: buraco até a próxima fala
    const proxIni = prox ? prox.inicio - ENTRA : null;
    if (reacaoDe != null) {
      // já tem reação: ela cobre o buraco até a próxima fala
    } else if (proxIni != null && proxIni - fim > BURACO) {
      const reage = ouvinte && ouvinte !== f.quem ? ouvinte : null;
      planos.push(reage
        ? { de: fim, tipo: 'close', quem: reage, ouvinte: f.quem, lado: -1, fala: i, reacao: true, mov: 'empurra' }
        : { de: fim, tipo: 'geral', quem: f.quem, ouvinte, lado: 1, fala: i, mov: 'deriva' });
    } else if (!prox) {
      planos.push({ de: fim, tipo: 'geral', quem: f.quem, ouvinte, lado: 1, fala: i, mov: 'recua' });
    }
  });
  planos.sort((a, b) => a.de - b.de);
  // tira plano que duraria menos de 0,35 s (pisca-pisca cansa)
  const limpos = planos.filter((p, i) => i === 0 || (planos[i + 1]?.de ?? 9999) - p.de >= 0.35);
  limpos.forEach((p, i) => { p.ate = limpos[i + 1]?.de ?? 9999; });
  return limpos;
}

// legenda: palavrão entre chaves vira p*rra
const censurar = (w) => w.replace(/\{([^}]+)\}/g, (_, x) => x.replace(/[aeiouáéíóú]/i, '*'));

export const Esquete3D = ({ esquete }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const falas = esquete?.falas ?? [];
  const planos = useMemo(() => montarPlanos(falas), [esquete]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!esquete || !falas.length) return <AbsoluteFill style={{ backgroundColor: CEU }} />;
  const escritorio = esquete.cenario === 'escritorio' || !['abismo', 'floresta'].includes(esquete.cenario);
  const abismo = esquete.cenario === 'abismo';

  // fala atual (a que está no ar ou a próxima, durante a pausa antes dela)
  const idx = Math.max(0, falas.findLastIndex((f) => t >= f.inicio - (f.pausa_antes ?? 0) - 0.06));
  const fala = falas[idx];
  const local = t - fala.inicio;
  const noAr = local >= 0 && local <= fala.duracao;
  const plano = planos.findLast((p) => t >= p.de) ?? planos[0];
  const kPlano = t - plano.de;

  // ---------- eventos da obra (abismo/floresta) ----------
  const ev = {};
  for (const f of falas) if (f.evento) ev[f.evento] = f;
  const em = (nome, atraso = 0) => (ev[nome] ? ev[nome].inicio + atraso : null);
  const tCodex = em('obra_codex', 0.3), tCai = em('obra_cai', 0.35), tClaude = em('obra_claude', 0.3);
  const duraClaude = ev.obra_claude ? Math.max(2.2, ev.obra_claude.duracao) : 2.4;
  const atravessa = ev.dev_atravessa ? [ev.dev_atravessa.inicio, ev.dev_atravessa.inicio + Math.max(3, ev.dev_atravessa.duracao)] : null;
  const zDev = atravessa ? interpolate(t, atravessa, [0, OUTRO_LADO - 0.8], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  const andando = atravessa && t >= atravessa[0] && t <= atravessa[1];

  // ---------- onde cada um fica ----------
  const quemFala = [...new Set(falas.map((f) => f.quem))];
  const humanos = quemFala.filter((q) => HUMANO(q) && q !== 'dev').slice(0, 4);
  const LUG = escritorio ? [[1.5, 0, 0.05], [-1.5, 0, 0.05], [2.4, 0, -0.65], [-2.4, 0, -0.65]] : [[1.35, 0, -0.35], [-1.35, 0, -0.35], [2.5, 0, -0.9], [-2.5, 0, -0.9]];
  const pos = { dev: escritorio ? [0, 0, 0.35] : [0, 0, zDev] };
  humanos.forEach((q, i) => { pos[q] = LUG[i]; });
  const temObra = falas.some((f) => f.evento);
  const mostraCodex = quemFala.includes('codex') || temObra;
  const mostraClaude = quemFala.includes('claude') || temObra;
  if (mostraCodex) pos.codex = escritorio ? [0.95, 1.75, -1.05] : (tClaude != null && t >= tClaude - 0.3 && t < (atravessa?.[0] ?? 999) ? [3.4, 2.6, -2] : [abismo ? 1.25 : 1.9, 2.2, -0.8]);
  if (mostraClaude) pos.claude = escritorio ? [-0.95, 1.8, -1.05] : [abismo ? -1.25 : -1.9, 2.3, -0.8];
  const cabeca = (q) => (HUMANO(q) ? somar(pos[q] ?? [0, 0, 0], [0, 1.78, 0]) : somar(pos[q] ?? [0, 2, 0], [0, q === 'codex' ? 0.45 : 0.5, 0]));

  // quem está falando agora (pra todo mundo olhar pra ele)
  const falante = noAr ? fala.quem : plano.reacao ? plano.ouvinte : fala.quem;
  const alvoOlhar = cabeca(falante);
  // cada humano vira o corpo pra quem fala (o falante vira pra quem ele responde)
  const yawDe = (q) => {
    const p = pos[q];
    if (!p) return 0;
    const outro = q === falante ? (fala.quem === q ? (falas[idx - 1]?.quem ?? falas[idx + 1]?.quem) : falante) : falante;
    if (!outro || outro === q || !pos[outro]) return q === 'dev' ? 0 : -Math.sign(p[0]) * 0.6;
    const y = yawPara(p, pos[outro]);
    // ninguém dá as costas pra câmera: vira no máximo ~35° pro lado de quem conversa
    return Math.max(-0.62, Math.min(0.62, y * 0.55));
  };

  // boca: abre nas palavras (tempos do tempos.json), fecha entre elas
  const boca = (q) => {
    if (!noAr || fala.quem !== q) return 0;
    const w = (fala.palavras ?? []).find((p) => local >= p.ini && local <= p.fim + 0.04);
    if (!w && fala.palavras?.length) return 0;
    return 0.35 + 0.65 * Math.abs(Math.sin((local - (w?.ini ?? 0)) * 17));
  };
  const reacaoAgora = plano.reacao ? plano.quem : null;
  const falaReacao = plano.reacao ? falas[plano.fala] : null;
  const choque = falaReacao && (falaReacao.numero || falaReacao.inserto || ['❗', '💀'].includes(falaReacao.emoji));
  const emocaoDe = (q) => {
    if (q === reacaoAgora) return choque ? 'susto' : q === 'dev' ? 'raiva' : 'desconfiado';
    if (q === fala.quem && t >= fala.inicio - 0.3) return emocaoDaFala(fala, q);
    if (q === 'dev') return ['chefe', 'cliente', 'codex', 'professor'].includes(falante) ? 'desconfiado' : 'raiva';
    return ['chefe', 'cliente', 'estagiario'].includes(q) ? 'feliz' : 'neutro';
  };
  const poseDe = (q) => {
    if (q === 'dev' && andando) return 'andar';
    if (q === fala.quem && fala.pose && fala.pose !== 'andar') return fala.pose;
    if (q === 'dev' && q !== fala.quem && ['chefe', 'cliente', 'professor'].includes(fala.quem)) return 'braco_cruzado';
    if (q === reacaoAgora && q === 'dev' && choque) return 'facepalm';
    return 'parado';
  };

  // ---------- câmera do plano atual ----------
  const cams = {};
  const H = cabeca(plano.quem);
  const yawQ = HUMANO(plano.quem) ? yawDe(plano.quem) : 0;
  const dist = HUMANO(plano.quem) ? 2.75 : 2.35;
  cams.close = HUMANO(plano.quem)
    ? { pos: somar(H, vezes(frente(yawQ), dist), vezes(direita(yawQ), 0.5 * plano.lado), [0, 0.05, 0]), alvo: somar(H, [0, -0.32, 0]) }
    // IA flutuando: câmera de frente, puxada pro meio da sala e um pouco de cima (sem ninguém no caminho)
    : { pos: somar(H, [-Math.sign(H[0] || 1) * 0.45, 0.3, dist]), alvo: somar(H, [0, -0.1, 0]) };
  cams.medio = HUMANO(plano.quem)
    ? { pos: somar(H, vezes(frente(yawQ * 0.6), 3.9), vezes(direita(yawQ), -0.6 * plano.lado), [0, -0.15, 0]), alvo: somar(H, [0, -0.6, 0]) }
    : cams.close;
  // ângulos pra variar a encenação: de baixo (contra-plongée) e de cima (plongée)
  cams.baixo = { pos: somar(H, vezes(frente(yawQ), 2.1), vezes(direita(yawQ), 0.35 * plano.lado), [0, -1.05, 0]), alvo: somar(H, [0, 0.15, 0]) };
  cams.cima = { pos: somar(H, vezes(frente(yawQ), 2.0), [0, 1.45, 0]), alvo: somar(H, [0, -0.4, 0]) };
  cams.geral = escritorio ? { pos: [0, 2.25, 5.3], alvo: [0, 1.45, -0.6] } : { pos: [0, 3.0, (andando || (atravessa && t > atravessa[1]) ? OUTRO_LADO - 0.8 : 0) + 7.2], alvo: [0, 1.5, -1.2] };
  cams.tela = { pos: [MONITOR[0] + 0.15, 1.5, MESA_Z + 1.25], alvo: [MONITOR[0], 1.42, MESA_Z - 0.25] };
  cams.obra = abismo ? { pos: [1.8, 4.0, 4.8], alvo: [0.3, -0.3, -4.2] } : { pos: [0, 4.0, 4.6], alvo: [X_OBRA, 1.5, Z_OBRA] };
  cams.atravessa = { pos: [2.2, 3.4, zDev + 5], alvo: [0, 1.0, zDev - 2] };
  cams.final = { pos: [0.4, 2.4, zDev + 4.3], alvo: [0.6, 1.9, zDev] };
  const base = cams[plano.tipo] ?? cams.close;
  // movimento dentro do plano: empurra devagar + câmera na mão + soco de zoom no grito
  const grito = /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}/.test(String(fala.texto).replace(/\{[^}]*\}/g, '')) && plano.fala === idx && !plano.reacao;
  const soco = grito && local > fala.duracao * 0.3 ? Math.min(1, (local - fala.duracao * 0.3) / 0.1) * 0.16 : 0;
  // movimento do plano (v2): cada plano anda de um jeito, suave do começo ao fim
  const durPlano = Math.max(0.4, Math.min(6, (plano.ate ?? 9999) - plano.de));
  const kMov = Math.min(1, kPlano / durPlano);
  const suave = kMov * kMov * (3 - 2 * kMov);
  // IA flutuando (codex/claude): só empurra, porque girar põe a cabeça de alguém na frente
  const humanoNoPlano = HUMANO(plano.quem) && ['close', 'medio'].includes(plano.tipo);
  const mv = humanoNoPlano || plano.tipo === 'geral' ? (plano.mov ?? 'empurra') : 'empurra';
  // o giro vai sempre pro lado de fora da roda (nunca atravessa os outros personagens)
  const ladoFora = humanoNoPlano ? (Math.sign(H[0]) || plano.lado) : plano.lado;
  const empurra = (mv === 'empurra' ? suave * 0.16 : mv === 'recua' ? (1 - suave) * 0.14 - 0.04 : mv === 'deriva' ? suave * 0.05 : suave * 0.06) + soco;
  // arco: gira em volta do rosto (até ~9°); deriva: desliza de lado; chicote: entra girando rápido e assenta em 0,18 s
  const giro = (mv === 'arco' ? suave * 0.18 * -ladoFora : 0)
    + (plano.chicote && (humanoNoPlano || plano.tipo === 'geral') && kPlano < 0.18 ? (1 - kPlano / 0.18) ** 2 * 0.35 * -ladoFora : 0);
  if (giro) {
    const [ax, , az] = base.alvo;
    const dx = base.pos[0] - ax, dz = base.pos[2] - az;
    const c = Math.cos(giro), s = Math.sin(giro);
    base.pos = [ax + dx * c - dz * s, base.pos[1], az + dx * s + dz * c];
  }
  if (mv === 'deriva') base.pos = somar(base.pos, vezes(direita(yawQ), suave * 0.25 * ladoFora));
  const dirCam = v3(base.alvo).sub(v3(base.pos));
  // tremida: impacto do carimbo/número, surto do dev, obra desabando
  const impactos = [];
  falas.forEach((f) => { if (f.inserto?.tipo === 'carimbo' || f.numero) impactos.push(f.inicio + 0.08); });
  if (tCai != null) impactos.push(tCai);
  const ultimoImpacto = impactos.filter((x) => t >= x).pop();
  const kImp = ultimoImpacto != null ? t - ultimoImpacto : 9;
  const treme = (kImp < 0.45 ? (0.45 - kImp) * 0.12 : 0) + (fala.pose === 'surtar' && noAr ? 0.012 : 0);
  const mao = [Math.sin(t * 1.3) * 0.012 + Math.sin(t * 47) * treme, Math.sin(t * 1.7 + 1) * 0.01 + Math.cos(t * 53) * treme, 0];
  const camPos = somar(base.pos, vezes([dirCam.x, dirCam.y, dirCam.z], empurra), mao);
  const camAlvo = somar(base.alvo, vezes(mao, 0.5));
  // linha de visão livre (regra do claude-animated-shorts): quem fica entre a câmera e o alvo some do plano
  const bloqueia = (q) => {
    if (!pos[q] || q === plano.quem) return false;
    const pc = [pos[q][0], (pos[q][1] ?? 0) + 1.2, pos[q][2]];
    const d = [camAlvo[0] - camPos[0], camAlvo[1] - camPos[1], camAlvo[2] - camPos[2]];
    const L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
    const k = ((pc[0] - camPos[0]) * d[0] + (pc[1] - camPos[1]) * d[1] + (pc[2] - camPos[2]) * d[2]) / L2;
    if (k <= 0.02 || k >= 0.92) return false;
    const pt = [camPos[0] + d[0] * k, camPos[1] + d[1] * k, camPos[2] + d[2] * k];
    return Math.hypot(pc[0] - pt[0], pc[2] - pt[2]) < 0.55 || Math.hypot(pc[0] - camPos[0], pc[2] - camPos[2]) < 0.6;
  };
  // tranco com inclinação nos impactos (decai em ~7 quadros) e leve inclinação no grito
  const roll = (kImp < 0.25 ? (1 - kImp / 0.25) * 0.075 * (Math.floor(ultimoImpacto * 10) % 2 ? 1 : -1) : 0) + (grito && local < fala.duracao ? 0.035 * plano.lado : 0);

  // ---------- sobreposições ----------
  const idxEtiqueta = falas.slice(0, idx + 1).findLastIndex((f) => f.etiqueta && t >= f.inicio - 0.1);
  const etiqueta = idxEtiqueta >= 0 ? falas[idxEtiqueta].etiqueta : null;
  const entraEtiqueta = idxEtiqueta >= 0 ? spring({ frame: frame - Math.round(falas[idxEtiqueta].inicio * fps), fps, config: { damping: 14 } }) : 0;
  const entra = spring({ frame: frame - Math.round(fala.inicio * fps), fps, config: { damping: 12 } });
  const fimCard = esquete.fim && t >= esquete.fim.inicio;
  // emoji em cima da cabeça de quem fala
  const emojiPos = fala.emoji && local > 0.05 && local < fala.duracao + 0.3 ? naTela(somar(cabeca(fala.quem), [0, 0.62, 0]), camPos, camAlvo, width, height) : null;
  const kEmoji = local - 0.05;
  // inserto da fala atual
  // o inserto sai quando a próxima fala entra (não invade a cena seguinte)
  const insertoFala = falas.findLast((f, i) => f.inserto && t >= f.inicio && t <= Math.min(f.inicio + (f.ocupa ?? f.duracao) + 0.25, (falas[i + 1]?.inicio ?? 1e9) - 0.04));
  // flash branco no carimbo/número
  const flash = kImp < 0.12 ? (0.12 - kImp) * 4 : 0;
  // legenda palavra a palavra (a palavra da vez fica amarela)
  const palavrasLegenda = String(fala.texto).split(/\s+/).filter(Boolean);
  const nPal = fala.palavras?.length ? (fala.palavras.findLastIndex((p) => local >= p.ini - 0.02)) : -1;
  const mostrarLegenda = !fimCard && local > -0.05 && local < fala.duracao + 0.3;
  // só 3 palavras por vez (bloco da palavra da vez); sem tempo por palavra, mostra a frase toda
  const iniBloco = fala.palavras?.length ? Math.floor(Math.max(0, nPal) / 3) * 3 : 0;
  const blocoLegenda = fala.palavras?.length ? palavrasLegenda.slice(iniBloco, iniBloco + 3) : palavrasLegenda;

  // cena MOTION (2D, estilo explicador): cobre o 3D enquanto a fala marcada com "cena": "motion" está no ar
  // entra 0,12 s antes da fala e sai 0,04 s depois da próxima começar: cobre o corte da câmera 3D (que acontece 0,05 s antes da fala)
  const iMotion = falas.findIndex((f, i) => f.cena === 'motion' && t >= f.inicio - 0.12 && t < (falas[i + 1]?.inicio ?? f.inicio + (f.ocupa ?? f.duracao) + 0.3) - 0.04);
  const motion = iMotion >= 0 ? falas[iMotion] : null;
  // falas motion seguidas são UM bloco: entra uma vez só e não pisca o 3D entre elas
  let iIni = iMotion, iFim = iMotion;
  while (iIni > 0 && falas[iIni - 1].cena === 'motion') iIni--;
  while (iMotion >= 0 && falas[iFim + 1]?.cena === 'motion') iFim++;
  const kBloco = motion ? t - falas[iIni].inicio + 0.12 : 0;
  const fimBloco = motion ? (falas[iFim + 1]?.inicio ?? 1e9) - 0.04 : 0;
  // o 3D volta a ser desenhado 0,2 s antes do bloco acabar (escondido), pra não sair um quadro escuro na volta
  const esconde3D = motion && kBloco > 0.2 && t < fimBloco - 0.2;

  // ---------- sons ----------
  const sons = (() => {
    const lista = [];
    const add = (tt, nome, vol) => { if (tt >= 0) lista.push([tt, nome, vol]); };
    add(0.02, 'impacto', 0.3);
    planos.forEach((p, i) => {
      if (i === 0) return;
      const ant = planos[i - 1];
      if (p.reacao) { if (falas[p.fala]?.numero || falas[p.fala]?.inserto || ['❗', '💀'].includes(falas[p.fala]?.emoji)) add(p.de, 'vinil', 0.3); return; }
      if (p.tipo !== ant.tipo || p.tipo === 'geral' || p.tipo === 'tela') add(p.de, 'swish', 0.16);
      else add(p.de, 'swish', 0.08);
    });
    let etiq = null;
    falas.forEach((f) => {
      if (f.etiqueta && f.etiqueta !== etiq) { add(f.inicio - 0.05, 'toc', 0.35); etiq = f.etiqueta; }
      if (f.numero) add(f.inicio + 0.05, 'impacto', 0.4);
      if (f.emoji) add(f.inicio + 0.05, f.emoji === '✨' ? 'brilho' : f.emoji === '💢' ? 'soco' : 'pop', f.emoji === '💢' ? 0.22 : 0.32);
      if (f.pose === 'surtar') add(f.inicio, 'soco', 0.3);
      const iF = falas.indexOf(f);
      if (iF > 0 && (f.cena === 'motion') !== (falas[iF - 1].cena === 'motion')) add(f.inicio - 0.08, 'whoosh', 0.3);
      for (const [d, nome, vol] of sonsDoInserto(f.inserto)) add(f.inicio + d, nome, vol);
      if (f.evento === 'obra_codex') add(f.inicio + 0.3, 'pop', 0.4);
      if (f.evento === 'obra_cai') { add(f.inicio + 0.35, 'crack', 0.5); add(f.inicio + 0.5, 'pedra', 0.4); }
      if (f.evento === 'obra_claude') add(f.inicio + 0.3, 'brilho', 0.35);
    });
    if (esquete.fim) add(esquete.fim.inicio, 'ding', 0.35);
    return lista;
  })();
  // música: abaixa quando alguém fala (ducking), volta nas pausas
  const volMusica = (f) => {
    const tt = f / fps;
    const base = esquete.trilha?.volume ?? 0.1;
    const falando = falas.some((x) => tt >= x.inicio - 0.1 && tt <= x.inicio + x.duracao + 0.1);
    const fim = esquete.fim && tt >= esquete.fim.inicio ? 1.6 : 1;
    return (falando ? base * 0.42 : base) * fim;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#17122e' }}>
      {/* cena motion cobrindo a tela toda: não precisa desenhar o 3D por baixo (render bem mais rápido) */}
      {esconde3D ? null : (
      <ThreeCanvas width={width} height={height} shadows camera={{ fov: FOV }}>
        {escritorio ? <LuzesEscritorio /> : <Luzes />}
        <Camera pos={camPos} alvo={camAlvo} roll={roll} />
        {/* luz de rosto: acompanha a câmera, suave e quente (ninguém fica no escuro) */}
        <pointLight position={somar(camPos, [0.4, 0.6, 0])} intensity={escritorio ? 7 : 10} distance={7} decay={2} color="#ffd9b8" />
        {escritorio ? <Escritorio3D t={t} /> : <Cenario abismo={abismo} />}
        {!escritorio && (abismo ? (
          <>
            <PonteRuim t={t} nasce={tCodex ?? 999} cai={tCai ?? 999} />
            <PonteBoa t={t} nasce={tClaude ?? 999} dura={duraClaude} />
          </>
        ) : (
          <>
            {!(tClaude != null && t >= tClaude && (tCai == null || t > tCai + 1.5)) && <ObraCodex t={t} nasce={tCodex} cai={tCai} />}
            <ObraClaude t={t} nasce={tClaude} dura={duraClaude} />
          </>
        ))}
        {['dev', ...humanos].filter((q) => !bloqueia(q)).map((q, i) => {
          const yaw = andando && q === 'dev' ? Math.PI : yawDe(q);
          const olhar = q === falante ? 0 : Math.max(-0.6, Math.min(0.6, (yawPara(pos[q], alvoOlhar) - yaw)));
          return (
            <Boneco key={q} quem={q} p={pos[q]} virado={yaw} pose={poseDe(q)} emocao={emocaoDe(q)} fala={boca(q)} t={t + i * 1.7} semente={i}
              olharX={olhar} susto={q === reacaoAgora && q === 'dev' && choque && kPlano > 0.15 ? 1 : 0} />
          );
        })}
        {mostraCodex && !bloqueia('codex') && <Robo p={pos.codex} t={t} fala={boca('codex')} olhar={escritorio ? -0.5 : -0.4} />}
        {mostraClaude && !bloqueia('claude') && <Polvo p={pos.claude} t={t} fala={boca('claude')} olhar={escritorio ? 0.5 : 0.4} />}
      </ThreeCanvas>
      )}

      {/* clima: vinheta escura nas bordas (puxa o olho pro rosto) */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 45%, rgba(8,4,24,.55) 100%)', pointerEvents: 'none' }} />

      {/* áudio: falas, efeitos e música */}
      {falas.map((f, i) => (f.audio ? (
        <Sequence key={`f${i}`} from={Math.round(f.inicio * fps)}>
          <Audio src={staticFile(f.audio)} playbackRate={f.velocidade ?? 1} />
        </Sequence>
      ) : null))}
      {sons.map(([tt, nome, vol], i) => (
        <Sequence key={`s${i}`} from={Math.round(tt * fps)} durationInFrames={Math.round(2 * fps)}>
          <Audio src={staticFile(`sons/${nome}.wav`)} volume={vol} />
        </Sequence>
      ))}
      {esquete.trilha ? <Audio src={staticFile(esquete.trilha.arquivo)} volume={volMusica} loop /> : null}

      {motion && !fimCard ? <CenaMotion quem={motion.quem} k={kBloco} t={t} falando={noAr && fala.quem === motion.quem} /> : null}

      {/* inserto (a história virando coisa na tela) */}
      {insertoFala && !fimCard ? (
        // na cena motion o inserto é o protagonista: desce pro meio da tela e cresce
        <AbsoluteFill style={motion ? { transform: 'translateY(290px)' } : undefined}><Inserto x={insertoFala.inserto} k={t - insertoFala.inicio} dur={insertoFala.ocupa ?? insertoFala.duracao} /></AbsoluteFill>
      ) : null}

      {/* emoji em cima da cabeça */}
      {emojiPos && !fimCard && !motion ? (
        <div style={{ position: 'absolute', left: emojiPos[0] - 70, top: emojiPos[1] - 120 + Math.sin(t * 6) * 8, width: 140, textAlign: 'center', fontSize: 120,
          transform: `scale(${Math.min(1, kEmoji / 0.12) * (1 + Math.max(0, 0.25 - kEmoji) * 1.6)}) rotate(${Math.sin(t * 5) * 8}deg)`, filter: 'drop-shadow(0 6px 0 rgba(0,0,0,.35))' }}>
          {fala.emoji}
        </div>
      ) : null}

      {/* placa da obra (clareira) */}
      {!escritorio && !abismo && !etiqueta && tCodex != null && t >= tCodex && (
        <div style={{ position: 'absolute', top: 210, width: '100%', textAlign: 'center', fontFamily: ANTON, fontSize: 46, letterSpacing: 3, color: '#ffe9a8', textShadow: '0 4px 0 #000', opacity: 0.9 }}>OBRA: {esquete.obra}</div>
      )}

      {/* número gigante */}
      {fala.numero && !fimCard && local > -0.05 && local < fala.duracao + 0.35 && (
        <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'center', paddingTop: 330 }}>
          <div style={{ transform: `scale(${0.4 + entra * 0.6}) rotate(${(1 - entra) * -8}deg)`, opacity: entra, fontFamily: ANTON, fontSize: 190, lineHeight: 1,
            color: '#ffd84a', WebkitTextStroke: '12px #111', paintOrder: 'stroke fill', textShadow: '0 12px 0 #111' }}>{fala.numero}</div>
        </AbsoluteFill>
      )}

      {/* etiqueta da cena (fica até a próxima) */}
      {etiqueta && !fimCard && !(esquete.gancho && t < 2.6) && (
        <div style={{ position: 'absolute', top: 150, width: '100%', display: 'flex', justifyContent: 'center' }}>
          <div key={etiqueta} style={{ transform: `scale(${0.8 + entraEtiqueta * 0.2}) rotate(-1.5deg)`, opacity: entraEtiqueta, background: '#ffd84a', color: '#111',
            fontFamily: ANTON, fontSize: 50, letterSpacing: 2, padding: '10px 34px', borderRadius: 16, border: '5px solid #111', boxShadow: '0 8px 0 #111' }}>{etiqueta}</div>
        </div>
      )}

      {/* GANCHO: já no frame 0 */}
      {esquete.gancho && t < 2.6 && (
        <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'center', paddingTop: 250, opacity: interpolate(t, [2.2, 2.6], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
          <div style={{ width: 960, textAlign: 'center', fontFamily: ANTON, fontSize: 96, lineHeight: 1.02, color: 'white', textTransform: 'uppercase',
            WebkitTextStroke: '12px #111', paintOrder: 'stroke fill', textShadow: '0 12px 0 #111', transform: `rotate(-2deg) scale(${Math.min(1, t / 0.15) * (1 + 0.03 * Math.sin(t * 6))})` }}>{esquete.gancho}</div>
        </AbsoluteFill>
      )}

      {/* legenda: frase inteira, palavra da vez em amarelo */}
      {mostrarLegenda && (
        <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 500 }}>
          <div style={{ transform: `scale(${0.88 + entra * 0.12})`, opacity: entra, maxWidth: 920, textAlign: 'center', fontFamily: ANTON, fontSize: fala.palavras?.length ? 92 : 74, lineHeight: 1.08, textTransform: 'uppercase',
            WebkitTextStroke: '9px #111', paintOrder: 'stroke fill', textShadow: '0 6px 0 #111' }}>
            {fala.quem !== 'dev' && <div style={{ fontSize: 40, color: COR_NOME[fala.quem] ?? '#fff', letterSpacing: 3 }}>{fala.quem === 'estagiario' ? 'estagiário' : fala.quem === 'mae' ? 'mãe' : fala.quem}</div>}
            {blocoLegenda.map((w, j) => {
              const i = iniBloco + j;
              const caps = w.length > 2 && w === w.toUpperCase() && /\p{L}/u.test(w);
              return <span key={i} style={{ color: i === nPal && noAr ? '#ffd84a' : caps ? '#ff7a3d' : i <= nPal || !fala.palavras?.length ? 'white' : 'rgba(255,255,255,.55)' }}>{censurar(w)}{' '}</span>;
            })}
          </div>
        </AbsoluteFill>
      )}

      {/* flash do impacto */}
      {flash > 0 ? <AbsoluteFill style={{ background: `rgba(255,255,255,${Math.min(0.5, flash)})` }} /> : null}

      {/* CARD FINAL: pedido de follow (+ palavra do funil) */}
      {fimCard && (() => {
        const e = spring({ frame: frame - Math.round(esquete.fim.inicio * fps), fps, config: { damping: 12 } });
        return (
          <AbsoluteFill style={{ background: `rgba(16,10,36,${0.8 * e})`, justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 34 }}>
            <div style={{ transform: `scale(${0.6 + 0.4 * e})`, fontFamily: ANTON, fontSize: 84, color: '#ffd84a', textAlign: 'center', width: 940, lineHeight: 1.05, WebkitTextStroke: '8px #111', paintOrder: 'stroke fill' }}>{esquete.fim.chamada}</div>
            <div style={{ transform: `scale(${0.6 + 0.4 * e})`, background: 'white', color: '#111', fontFamily: ANTON, fontSize: 76, padding: '14px 44px', borderRadius: 999, border: '6px solid #111', boxShadow: '0 10px 0 #111' }}>SEGUE {esquete.fim.arroba}</div>
            {esquete.fim.palavra && (() => {
              const letras = Math.min(esquete.fim.palavra.length, Math.max(0, Math.floor((t - esquete.fim.inicio - 0.4) * 10)));
              return <>
                <div style={{ opacity: e, width: 880, background: 'white', borderRadius: 28, border: '5px solid #111', padding: '22px 30px', display: 'flex', alignItems: 'center', gap: 18, boxShadow: '0 10px 0 #111' }}>
                  <span style={{ fontFamily: ANTON, fontSize: 60, color: '#111', flex: 1 }}>{esquete.fim.palavra.slice(0, letras)}<span style={{ opacity: Math.floor(t * 3) % 2 ? 1 : 0 }}>|</span></span>
                  <span style={{ fontFamily: ANTON, fontSize: 40, color: 'white', background: letras >= esquete.fim.palavra.length ? '#0095f6' : '#9cc9f5', borderRadius: 14, padding: '6px 20px' }}>Publicar</span>
                </div>
                <div style={{ opacity: e, fontFamily: ANTON, fontSize: 52, color: 'white', textAlign: 'center', width: 900 }}>comenta <span style={{ color: '#ffd84a' }}>{esquete.fim.palavra}</span> que eu te mando no direct</div>
              </>;
            })()}
          </AbsoluteFill>
        );
      })()}

      {/* marca d'água */}
      {esquete.marca ? (
        <div style={{ position: 'absolute', top: 1500, right: 60, fontFamily: ANTON, fontSize: 40, letterSpacing: 2, color: 'white', opacity: 0.55, WebkitTextStroke: '6px black', paintOrder: 'stroke fill' }}>{esquete.marca}</div>
      ) : null}
    </AbsoluteFill>
  );
};
