import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { ErrorBox } from '@/components/error-box';
import { FormScreen } from '@/components/form-screen';
import { RecurringRuleForm } from '@/components/recurring/recurring-rule-form';
import type { RecurringRule } from '@/lib/api';

/**
 * Criar (/recurring-rule) ou editar (/recurring-rule?id=...) recorrência. Não
 * há GET /recurring/:id: a regra editada vem da lista já carregada.
 */
export default function RecurringRuleScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  // Lida uma vez: a lista recarregar por trás não troca o que está no formulário
  const [rule] = useState(() => {
    if (!params.id) return undefined;
    return (
      queryClient
        .getQueryData<RecurringRule[]>(['recurring'])
        ?.find((r) => r.id === params.id) ?? null
    );
  });

  if (rule === null) return <NotFound />;

  return (
    <FormScreen
      title={rule ? 'Editar recorrência' : 'Nova recorrência'}
      closeDisabled={saving}
    >
      <RecurringRuleForm rule={rule} onSavingChange={setSaving} />
    </FormScreen>
  );
}

/** Aberta por um link sem a lista carregada (ex.: o app foi reaberto aqui). */
function NotFound() {
  return (
    <FormScreen title='Editar recorrência'>
      <ErrorBox message='Não foi possível abrir esta recorrência. Volte para a lista e tente de novo.' />
      <Button
        variant='outline'
        className='self-start'
        onPress={() => router.back()}
      >
        voltar
      </Button>
    </FormScreen>
  );
}
