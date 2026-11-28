import { Card, Screen, T } from './components';

/** Página de texto legal (Termos, Privacidade): seções curtas, linguagem simples. */
export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: { title: string; body: string }[] }) {
  return (
    <Screen title={title} subtitle={`Atualizado em ${updated}`} back>
      {sections.map((s) => (
        <Card key={s.title}>
          <T variant="bodyStrong">{s.title}</T>
          <T variant="muted">{s.body}</T>
        </Card>
      ))}
    </Screen>
  );
}
