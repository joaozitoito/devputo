import React from 'react';

// Paletas da direção de arte. Cada vídeo usa UMA (o diretor de arte escolhe pelo clima da história).
// O que não muda nunca (o DNA do devputo): o mascote pixel, a fonte Anton nos títulos, a marca d'água,
// a voz e o humor. O que muda: cores, fundo, legenda, entrada dos cartões, visual da conversa.
export const PALETAS = {
  noite: { fundo: ['#3a2638', '#241a26', '#120c14'], cartao: '#f3ead8', tinta: '#1d1720', destaque: '#ff7a2f', escuro: '#2a1f2b' },
  terminal: { fundo: ['#123326', '#0b1f17', '#050d09'], cartao: '#e8f4ea', tinta: '#0d1f14', destaque: '#39d98a', escuro: '#0f2419' },
  madrugada: { fundo: ['#24356e', '#141f45', '#080d20'], cartao: '#eef2ff', tinta: '#121a33', destaque: '#ffd84a', escuro: '#18234a' },
  surto: { fundo: ['#6a1d1d', '#3a0e0e', '#160404'], cartao: '#fff1ea', tinta: '#2a0d0d', destaque: '#ff4a3b', escuro: '#3a1010' },
  kraft: { fundo: ['#d8c39c', '#bfa77e', '#8f7a57'], cartao: '#fffaf0', tinta: '#2b2118', destaque: '#d9412b', escuro: '#3a2e22', claro: true },
  neon: { fundo: ['#3a1257', '#1d0a2e', '#0a0412'], cartao: '#ffffff', tinta: '#1a0b26', destaque: '#ff4fd8', escuro: '#22103a' },
};

export const TemaContext = React.createContext(PALETAS.noite);
export const useTema = () => React.useContext(TemaContext);
export const paleta = (nome) => PALETAS[nome] ?? PALETAS.noite;
