import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput } from 'react-native';

import {
  addMonths,
  formatDateBR,
  ImportError,
  monthYearLabel,
  parsePdfText,
  parseStatement,
  prepareImport,
  today,
  type FinanceState,
  type ParsedStatement,
  type ImportPreview,
  type ImportTarget,
} from '@/core';
import { extractPdfText, PDF_SUPPORTED, PdfPasswordError } from '@/lib/pdfText';
import { isPdfAsset, readPickedBytes, readPickedFile } from '@/lib/readFile';
import { newId, useFinance } from '@/store/useFinance';
import { Button, Card, Check, Chips, Field, IconBadge, ListRow, Money, Pill, Row, Screen, SectionHeader, T, type IconName } from '@/ui/components';
import { C, F, S } from '@/ui/theme';

export default function Importar() {
  const s = useFinance();
  const targets = [
    ...s.accounts.map((a) => ({ value: `acc:${a.id}`, label: a.name, icon: 'wallet' as IconName })),
    ...s.cards.map((c) => ({ value: `card:${c.id}`, label: `Fatura ${c.name}`, icon: 'card' as IconName })),
  ];
  const [target, setTarget] = useState(targets[0]?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [lockedPdf, setLockedPdf] = useState<{ data: ArrayBuffer; name: string; wrong: boolean } | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');

  const toTarget = (v: string): ImportTarget => (v.startsWith('card:') ? { cardId: v.slice(5) } : { accountId: v.slice(4) });

  const showParsed = (parse: () => ParsedStatement, fileName: string) => {
    setError('');
    setHint('');
    try {
      const parsed = parse();
      const isCardTarget = target.startsWith('card:');
      if (parsed.kind === 'cartao' && !isCardTarget && s.cards.length) {
        setHint('Este arquivo parece uma fatura de cartão. Se for, escolha o cartão acima e importe de novo.');
      }
      const p = prepareImport(s as FinanceState, parsed, toTarget(target), fileName, newId);
      setPreview(p);
      setAccepted(new Set(p.suggestions.filter((x) => x.confidence >= 0.6).map((x) => x.matchKey)));
    } catch (e) {
      setPreview(null);
      setError(e instanceof ImportError ? e.message : 'Não consegui ler este arquivo. Confira se é OFX, CSV ou PDF exportado pelo banco.');
    }
  };

  const process = (content: string, fileName: string) => showParsed(() => parseStatement(content, fileName), fileName);

  const openPdf = async (data: ArrayBuffer, name: string, password?: string) => {
    setError('');
    let text: string;
    try {
      // O pdf.js pode consumir o buffer; guardamos uma cópia para tentar de novo com senha.
      text = await extractPdfText(data.slice(0), password);
    } catch (e) {
      if (e instanceof PdfPasswordError) {
        setLockedPdf({ data, name, wrong: e.reason === 'errada' });
        return;
      }
      setError(e instanceof Error && e.message ? `Não consegui abrir o PDF. ${e.message}` : 'Não consegui abrir o PDF.');
      return;
    }
    setLockedPdf(null);
    setPdfPassword('');
    showParsed(() => parsePdfText(text, today()), name);
  };

  const pick = async () => {
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (isPdfAsset(asset)) {
        if (!PDF_SUPPORTED) {
          setError('No celular, a leitura de PDF chega em breve. Por enquanto, importe o PDF pelo site (monecont.vercel.app) ou use OFX/CSV.');
          return;
        }
        await openPdf(await readPickedBytes(asset), asset.name);
        return;
      }
      const content = await readPickedFile(asset);
      process(content, asset.name);
    } catch {
      setError('Não consegui abrir o arquivo. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!preview) return;
    const chosen = preview.suggestions.filter((x) => accepted.has(x.matchKey));
    s.applyImport(preview, chosen);
    router.replace(preview.needsReview > 0 ? '/revisar' : '/');
  };

  const byCategory = useMemo(() => {
    if (!preview) return [];
    const m = new Map<string, number>();
    for (const t of preview.newTransactions) {
      if (t.amount >= 0) continue;
      m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + Math.abs(t.amount));
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [preview]);

  if (!targets.length) {
    return (
      <Screen title="Importar extrato" back>
        <Card>
          <T variant="muted">Cadastre uma conta ou cartão primeiro, para o app saber de onde vem o extrato.</T>
          <Button label="Ir para ajustes" onPress={() => router.push('/ajustes')} />
        </Card>
      </Screen>
    );
  }

  if (preview) {
    const p = preview;
    const plans = p.newPlans;
    return (
      <Screen title="Seu Raio-X" subtitle="Confira antes de salvar" back>
        <Card>
          <Row>
            <Pill tone="mint" icon="checkmark">lido</Pill>
            <T variant="small" numberOfLines={1} style={{ flex: 1 }}>{p.record.fileName}</T>
          </Row>
          {p.record.periodStart && p.record.periodEnd ? (
            <T variant="small">
              Período {formatDateBR(p.record.periodStart)}/{p.record.periodStart.slice(0, 4)} a {formatDateBR(p.record.periodEnd)}/{p.record.periodEnd.slice(0, 4)}
              {p.statementDueMonth ? ` · fatura de ${monthYearLabel(p.statementDueMonth)}` : ''}
            </T>
          ) : null}
        </Card>

        <Row gap={S.sm}>
          <Stat value={p.newTransactions.length} label="novas" color={C.text} />
          <Stat value={p.suggestions.length} label="recorrentes" color={C.gold} />
          <Stat value={p.duplicates} label="já existiam" color={C.muted} />
        </Row>
        {p.matchedManual > 0 && (
          <T variant="small">{p.matchedManual} delas você já tinha lançado à mão: o app reconheceu e não duplicou.</T>
        )}
        {hint ? (
          <Card variant="alert">
            <T variant="muted">{hint}</T>
          </Card>
        ) : null}
        {p.warnings.map((w) => (
          <T key={w} variant="small" color={C.gold}>{w}</T>
        ))}

        {p.suggestions.length > 0 && (
          <>
            <SectionHeader title="Viraram contas fixas?" />
            <Card>
              <T variant="small">Marcadas viram despesas ou receitas fixas: entram na linha do tempo e nos lembretes.</T>
              {p.suggestions.map((x, i) => {
                const on = accepted.has(x.matchKey);
                return (
                  <Pressable
                    key={x.matchKey}
                    onPress={() => {
                      const next = new Set(accepted);
                      if (on) next.delete(x.matchKey);
                      else next.add(x.matchKey);
                      setAccepted(next);
                    }}>
                    <ListRow
                      last={i === p.suggestions.length - 1}
                      title={
                        <Row>
                          <Check on={on} />
                          <T variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{x.name} · dia {x.dayOfMonth}</T>
                        </Row>
                      }
                      subtitle={
                        <T variant="small" style={{ marginLeft: 28 }}>
                          {x.reason === 'padrao' ? `Apareceu em ${x.months} meses` : 'Costuma ser fixa'}
                          {x.variable ? ' · valor varia' : ''}
                        </T>
                      }
                      right={<Money value={x.amount} sign color={x.amount > 0 ? C.mint : C.text} />}
                    />
                  </Pressable>
                );
              })}
            </Card>
          </>
        )}

        {plans.length > 0 && (
          <>
            <SectionHeader title={`${plans.length} parcelamento(s) encontrados`} />
            <Card>
              {plans.map((pl, i) => (
                <ListRow
                  key={pl.id}
                  last={i === plans.length - 1}
                  icon="layers"
                  iconColor={C.blue}
                  title={pl.description}
                  subtitle={`${pl.total}x · termina em ${monthYearLabel(addMonths(pl.firstDueMonth, pl.total - 1))}`}
                  right={<Money value={pl.installmentAmount} />}
                />
              ))}
              <T variant="small">As parcelas restantes já vão aparecer nos próximos meses da linha do tempo.</T>
            </Card>
          </>
        )}

        {byCategory.length > 0 && (
          <>
            <SectionHeader title="Para onde foi o dinheiro" />
            <Card>
              {byCategory.map(([id, v], i) => {
                const cat = s.categories.find((c) => c.id === id);
                return (
                  <ListRow
                    key={id}
                    last={i === byCategory.length - 1}
                    icon={(cat?.icon ?? 'ellipse') as IconName}
                    iconColor={cat?.color}
                    title={cat?.name ?? id}
                    right={<Money value={v} />}
                  />
                );
              })}
            </Card>
          </>
        )}

        {p.needsReview > 0 && (
          <T variant="small">{p.needsReview} transação(ões) ficaram com categoria incerta. Você revisa em seguida, leva 1 minuto.</T>
        )}

        <Button label={p.newTransactions.length ? `Salvar ${p.newTransactions.length} transações` : 'Nada novo: concluir'} onPress={confirm} />
        <Button label="Escolher outro arquivo" variant="ghost" onPress={() => setPreview(null)} />
      </Screen>
    );
  }

  return (
    <Screen title="Importar extrato" back>
      <T variant="muted">
        Exporte o extrato ou a fatura no app do seu banco em OFX (melhor), CSV ou PDF. O app categoriza, encontra contas fixas e parcelas, e
        ignora o que já foi importado. Pode reimportar sempre que quiser.
      </T>

      <T variant="label">Este arquivo é de</T>
      <Chips options={targets} value={target} onChange={setTarget} />

      <Card style={{ alignItems: 'center', paddingVertical: S.xxl }}>
        <IconBadge icon="cloud-upload" color={C.gold} size={52} />
        <T variant="h3">Escolha o arquivo</T>
        <T variant="small" style={{ textAlign: 'center' }}>
          {PDF_SUPPORTED ? 'Formatos aceitos: .ofx, .csv e .pdf' : 'Formatos aceitos: .ofx e .csv. PDF: pelo site, e em breve no celular.'}
        </T>
        {busy ? <ActivityIndicator color={C.gold} /> : <Button label="Escolher arquivo" icon="document" onPress={pick} style={{ alignSelf: 'stretch', marginTop: S.sm }} />}
      </Card>

      {lockedPdf && (
        <Card variant="insight">
          <T variant="bodyStrong">Este PDF tem senha</T>
          <T variant="small">
            Muitos bancos protegem o extrato com parte do CPF (normalmente os 3 a 5 primeiros números). A senha só abre o arquivo neste aparelho e não fica salva.
          </T>
          <Field label="Senha do PDF" value={pdfPassword} onChangeText={setPdfPassword} secureTextEntry autoCapitalize="none" />
          {lockedPdf.wrong && <T variant="small" color={C.coral}>Senha incorreta. Tente de novo.</T>}
          <Button
            label="Abrir PDF"
            disabled={!pdfPassword}
            onPress={async () => {
              setBusy(true);
              try {
                await openPdf(lockedPdf.data, lockedPdf.name, pdfPassword);
              } finally {
                setBusy(false);
              }
            }}
          />
          <Button
            label="Cancelar"
            variant="ghost"
            onPress={() => {
              setLockedPdf(null);
              setPdfPassword('');
            }}
          />
        </Card>
      )}

      {error ? (
        <Card variant="alert">
          <T color={C.coral}>{error}</T>
        </Card>
      ) : null}

      <Pressable onPress={() => setPasteOpen(!pasteOpen)} hitSlop={8}>
        <T variant="small" color={C.gold}>{pasteOpen ? 'Fechar' : 'Ou cole o conteúdo do extrato (CSV ou OFX)'}</T>
      </Pressable>
      {pasteOpen && (
        <Card>
          <TextInput
            multiline
            value={pasted}
            onChangeText={setPasted}
            placeholder={'Data;Descrição;Valor\n03/11/2026;MERCADO;-120,50'}
            placeholderTextColor={C.faint}
            style={{ minHeight: 140, color: C.text, fontFamily: F.mono, fontSize: 12, textAlignVertical: 'top' }}
          />
          <Button label="Ler conteúdo" onPress={() => process(pasted, 'colado.csv')} disabled={!pasted.trim()} />
        </Card>
      )}

      <Card variant="inner">
        <T variant="bodyStrong">Como exportar</T>
        <T variant="small">
          Na maioria dos bancos: Extrato → escolha o período → Exportar/Compartilhar → OFX, CSV (Excel) ou PDF. Para fatura: Cartão → Fatura → Exportar ou baixar o PDF. PDF de foto ou digitalizado não dá para ler.
        </T>
      </Card>
    </Screen>
  );
}

function Stat({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <Card variant="inner" style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T variant="money" color={color} style={{ fontSize: 20, fontWeight: '700' }}>{value}</T>
      <T variant="small">{label}</T>
    </Card>
  );
}

