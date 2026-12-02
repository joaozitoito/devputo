// Palavras do funil = os "planos B" do devputo (marca registrada: comenta OVO, comenta TIJOLO...).
// Cada vídeo com funil pega a palavra usada há mais tempo, e o roteiro faz ele ameaçar ESSA profissão.
import { lerConfig } from './util.mjs';
import { lerEstado } from './producao.mjs';

export const PLANOS_B = [
  { palavra: 'OVO', profissao: 'vender ovo na feira' },
  { palavra: 'TIJOLO', profissao: 'virar pedreiro' },
  { palavra: 'CORRIDA', profissao: 'virar motorista de aplicativo' },
  { palavra: 'PASTEL', profissao: 'abrir uma barraca de pastel' },
  { palavra: 'COCO', profissao: 'vender coco na praia' },
  { palavra: 'MARMITA', profissao: 'vender marmita' },
];

export function proximoPlanoB() {
  const lista = lerConfig().funil?.planos_b ?? PLANOS_B;
  const usados = lerEstado().videos
    .filter((v) => v.funil?.palavra)
    .sort((a, b) => (b.atualizado_em ?? '').localeCompare(a.atualizado_em ?? ''))
    .map((v) => v.funil.palavra.toUpperCase());
  // a que foi usada há mais tempo (ou nunca)
  const ordem = [...lista].sort((a, b) => {
    const ia = usados.indexOf(a.palavra);
    const ib = usados.indexOf(b.palavra);
    return (ib === -1 ? 1e9 : ib) - (ia === -1 ? 1e9 : ia);
  });
  return ordem[0];
}
