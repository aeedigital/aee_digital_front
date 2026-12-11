// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const base = AEE.gerarBase(1);
const ativos = base.centros.filter(c => c.regionalId && c.status !== 'Inativa');
const de2026 = base.entregas.filter(e => e.ano === 2026);

test('mesma semente gera a mesma base', () => assert.deepEqual(AEE.gerarBase(1), AEE.gerarBase(1)));
test('28 regionais, 350 ativos e 366 centros', () => {
  assert.equal(base.regionais.length, 28);
  assert.equal(ativos.length, 350);
  assert.equal(base.centros.length, 366);
  assert.equal(base.centros.filter(c => !c.regionalId).length, 8);
  assert.equal(base.centros.filter(c => c.status === 'Inativa').length, 8);
});
test('toda resposta gerada é válida e cobre todos os tópicos', () => {
  for (const e of base.entregas) {
    const centro = base.centros.find(c => c.id === e.centroId);
    const pais = base.regionais.find(r => r.id === centro.regionalId).pais;
    for (const t of AEE.TOPICOS) {
      const r = e.respostas[t.id];
      assert.ok(r, e.centroId + ' ' + t.id);
      assert.deepEqual(AEE.validarTopico(t, r, { exterior: pais !== 'Brasil' }), {}, e.centroId + ' ' + e.ano + ' ' + t.id);
    }
  }
});
test('nenhuma entrega no futuro e todos os e-mails são de exemplo', () => {
  assert.equal(AEE.HOJE, '2026-03-10');
  assert.ok(base.entregas.every(e => e.entregueEm <= AEE.HOJE));
  const emails = JSON.stringify(base).match(/[\w.+-]+@[\w.-]+/g);
  assert.ok(emails.length > 100);
  assert.ok(emails.every(m => m.endsWith('@exemplo.org')));
});
test('2026 tem cerca de 70%, uma regional zerada, uma completa e pico em fevereiro', () => {
  const taxa = de2026.length / 350;
  assert.ok(taxa > 0.6 && taxa < 0.8, String(taxa));
  const entregou = new Set(de2026.map(e => e.centroId));
  const taxas = base.regionais.map(r => {
    const cs = ativos.filter(c => c.regionalId === r.id);
    return cs.filter(c => entregou.has(c.id)).length / cs.length;
  });
  assert.ok(taxas.includes(0)); assert.ok(taxas.includes(1));
  const porDia = {};
  for (const e of de2026) porDia[e.entregueEm] = (porDia[e.entregueEm] || 0) + 1;
  const [pico] = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0];
  assert.ok(pico.startsWith('2026-02'), pico);
  const analisadas = de2026.filter(e => e.analise).length / de2026.length;
  assert.ok(analisadas > 0.35 && analisadas < 0.65);
});
test('primeiro centro do ABC não entregou 2026 e tem 2025', () => {
  const primeiro = base.centros.find(c => c.regionalId === base.regionais[0].id);
  assert.equal(base.regionais[0].nome, 'ABC');
  assert.ok(!de2026.some(e => e.centroId === primeiro.id));
  assert.ok(base.entregas.some(e => e.centroId === primeiro.id && e.ano === 2025));
});
test('assistência: maioria atende duas vezes por semana e alguns oito vezes, com dois horários no mesmo dia', () => {
  const listas = base.entregas.filter(e => e.ano === 2025).map(e => e.respostas.assistencia)
    .filter(r => r.oferece).map(r => r.valores.agendas);
  const com = n => listas.filter(l => l.length === n).length;
  assert.ok(com(2) > listas.length / 2, String(com(2) / listas.length));
  assert.ok(com(8) > 0);
  assert.ok(listas.some(l => new Set(l.map(a => a.dia)).size < l.length));
});
