import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Clock, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { CategorySelect } from '@/components/category-select';
import { ChipSelect } from '@/components/chip-select';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ErrorBox } from '@/components/error-box';
import { FormField } from '@/components/form-field';
import { Icon } from '@/components/icon';
import { Input } from '@/components/input';
import { MoneyInput } from '@/components/money-input';
import { Text } from '@/components/text';
import { useToast } from '@/components/toast';
import { TypeAmountDetail } from '@/components/type-amount-detail';
import { TypeSelect, type TransactionType } from '@/components/type-select';
import {
  ApiError,
  createRecurringRule,
  deleteRecurringRule,
  getCategories,
  updateRecurringRule,
  type RecurringRule,
  type RecurringRuleInput,
} from '@/lib/api';
import { currentMonthISO, shortMonthLabel } from '@/lib/dashboard';
import { addMonths } from '@/lib/dates';
import {
  archivedCategory,
  categoryOptions,
  checkMoney,
  checkText,
  formatMoneyInput,
  startMonthOptions,
  writeErrorMessage,
} from '@/lib/forms';
import { invalidateAfterWrite, queryClient } from '@/lib/query-client';

type Field = 'amount' | 'description' | 'category' | 'day';
type Errors = Partial<Record<Field, string>>;

/** Dia do mês, inteiro de 1 a 31. */
function checkDay(text: string) {
  const value = Number(text.trim());
  if (!text.trim()) return { ok: false, error: 'Informe o dia.' } as const;
  if (!Number.isInteger(value) || value < 1 || value > 31) {
    return { ok: false, error: 'Use um dia de 1 a 31.' } as const;
  }
  return { ok: true, value } as const;
}

/** "2026-12" → "dezembro de 2026" (o aviso da edição). */
function longMonthLabel(month: string) {
  // Dia 2, como o shortMonthLabel: evita cair no mês anterior em fusos negativos
  return new Date(`${month}-02T12:00:00`).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Mês a partir do qual a edição vale (a regra do updateRecurringRule, como o
 * web): o mês atual e os atrasados são lançados antes com os dados antigos.
 * Uma regra que ainda não lançou nada vale desde o início escolhido. Pausada: null.
 */
function editEffectiveMonth(
  rule: RecurringRule,
  newStart: string,
  currentMonth: string,
) {
  if (!rule.active) return null;
  const launchesNow =
    rule.lastGeneratedMonth !== null || rule.startMonth <= currentMonth;
  if (!launchesNow) return newStart;
  const next = addMonths(currentMonth, 1);
  return newStart > next ? newStart : next;
}

/**
 * Meses de início: na criação, 12 atrás até 6 à frente. Na edição de uma regra
 * que já lançou, só o início atual ou meses depois do último lançado (decisão 18).
 */
function startOptions(rule?: RecurringRule) {
  const months = startMonthOptions();
  if (!rule) return months;
  if (!months.includes(rule.startMonth)) months.push(rule.startMonth);
  const last = rule.lastGeneratedMonth;
  return months
    .filter((m) => !last || m === rule.startMonth || m > last)
    .sort();
}

function isEqualInput(rule: RecurringRule, input: RecurringRuleInput) {
  return (
    input.description === rule.description &&
    input.amount === rule.amount &&
    input.type === rule.type &&
    input.category === (rule.category?.name ?? '') &&
    input.dayOfMonth === rule.dayOfMonth &&
    input.startMonth === rule.startMonth
  );
}

function isNotFound(error: Error) {
  return error instanceof ApiError && error.status === 404;
}

/** Recorrência excluída em outro aparelho: a lista por trás recarrega sem ela. */
function refreshIfGone(error: Error) {
  if (isNotFound(error)) void invalidateAfterWrite('recurring');
}

export type RecurringRuleFormProps = {
  /** Regra a editar; sem ela, o formulário cria uma nova. */
  rule?: RecurringRule;
  /** Avisa a tela que está salvando (para travar o fechar). */
  onSavingChange?: (saving: boolean) => void;
};

/**
 * Criar ou editar recorrência (RecurringDialog do web). Na edição, o aviso de
 * quando a mudança vale e "excluir recorrência" no fim, com confirmação. Ao
 * salvar, avisa, atualiza e fecha.
 */
export function RecurringRuleForm({
  rule,
  onSavingChange,
}: RecurringRuleFormProps) {
  const toast = useToast();
  const currentMonth = currentMonthISO();
  const editing = !!rule;

  const [type, setType] = useState<TransactionType>(rule?.type ?? 'expense');
  const [amount, setAmount] = useState(
    rule ? formatMoneyInput(rule.amount) : '',
  );
  const [description, setDescription] = useState(rule?.description ?? '');
  // Opcional na recorrência: "" = sem categoria
  const [category, setCategory] = useState(rule?.category?.name ?? '');
  const [day, setDay] = useState(rule ? String(rule.dayOfMonth) : '5');
  const [startMonth, setStartMonth] = useState(
    rule?.startMonth ?? currentMonth,
  );
  const [errors, setErrors] = useState<Errors>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const categories = useQuery({
    // Mesma chave da tela de Categorias: reaproveita o cache
    queryKey: ['categories', currentMonth],
    queryFn: () => getCategories(currentMonth),
  });
  const activeNames = categories.data?.map((c) => c.name);
  const categoryNames = categoryOptions(
    activeNames ?? [],
    // A da regra editada aparece como chip mesmo antes da lista chegar
    rule?.category?.name,
  );
  // Pode ser mantida, mas não escolhida para outra regra (decisão 13)
  const archived = archivedCategory(rule?.category?.name, activeNames);
  const [startMonths] = useState(() => startOptions(rule));

  const mutation = useMutation({
    mutationFn: (input: RecurringRuleInput) =>
      rule ? updateRecurringRule(rule.id, input) : createRecurringRule(input),
    onMutate: () => onSavingChange?.(true),
    onSettled: () => onSavingChange?.(false),
    onSuccess: () => {
      // Criar gera transações no servidor; editar pode gerar (regra que
      // passa a começar no passado): listas, totais e categorias mudam
      void invalidateAfterWrite('recurring');
      toast.show(
        'success',
        editing ? 'Recorrência atualizada.' : 'Recorrência criada.',
      );
    },
    onError: refreshIfGone,
  });

  const removal = useMutation({
    mutationFn: (id: string) => deleteRecurringRule(id),
    onMutate: () => onSavingChange?.(true),
    onSettled: () => onSavingChange?.(false),
    onSuccess: (_, id) => {
      // Sai da lista na hora; a recarga confirma
      queryClient.setQueryData<RecurringRule[]>(['recurring'], (rules) =>
        rules?.filter((r) => r.id !== id),
      );
      void invalidateAfterWrite('recurring');
      toast.show('success', 'Recorrência excluída. O histórico foi mantido.');
    },
    onError: refreshIfGone,
  });

  const saving = mutation.isPending;
  // Qualquer envio trava o formulário inteiro
  const busy = saving || removal.isPending;

  function saveErrorMessage(error: Error) {
    if (isNotFound(error)) {
      return 'Esta recorrência não existe mais. Ela pode ter sido excluída em outro aparelho.';
    }
    // O único 400 que a validação do app não evita: outro aparelho lançou um
    // mês depois que a tela abriu, e o início escolhido ficou para trás
    if (
      error instanceof ApiError &&
      error.status === 400 &&
      rule?.lastGeneratedMonth
    ) {
      return `Não foi possível salvar. O início precisa ser depois do último mês lançado (${shortMonthLabel(rule.lastGeneratedMonth)}). Atualize a tela e tente de novo.`;
    }
    return writeErrorMessage(error);
  }

  function clearError(field: Field) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit() {
    const amountCheck = checkMoney(amount);
    const descriptionCheck = checkText(description, {
      max: 200,
      empty: 'Informe a descrição.',
    });
    // Vazia é permitida; só o tamanho de uma nova é conferido
    const categoryCheck = category.trim()
      ? checkText(category, { max: 50, empty: '' })
      : ({ ok: true, value: '' } as const);
    const dayCheck = checkDay(day);
    setErrors({
      amount: amountCheck.ok ? undefined : amountCheck.error,
      description: descriptionCheck.ok ? undefined : descriptionCheck.error,
      category: categoryCheck.ok ? undefined : categoryCheck.error,
      day: dayCheck.ok ? undefined : dayCheck.error,
    });
    if (
      !amountCheck.ok ||
      !descriptionCheck.ok ||
      !categoryCheck.ok ||
      !dayCheck.ok
    )
      return;

    const input: RecurringRuleInput = {
      type,
      amount: amountCheck.value,
      description: descriptionCheck.value,
      category: categoryCheck.value,
      dayOfMonth: dayCheck.value,
      startMonth,
    };
    // Nada mudou: só fecha
    if (rule && isEqualInput(rule, input)) {
      router.back();
      return;
    }
    mutation.mutate(
      input,
      // Aqui, e não no useMutation: não dispara se a tela já fechou
      { onSuccess: () => router.back() },
    );
  }

  function remove(id: string) {
    removal.mutate(id, {
      onSuccess: () => {
        setConfirmingDelete(false);
        router.back();
      },
    });
  }

  return (
    <View className='gap-5'>
      {rule && (
        <EffectiveNotice
          month={editEffectiveMonth(rule, startMonth, currentMonth)}
        />
      )}

      <TypeSelect value={type} onChange={setType} disabled={busy} />

      <FormField label='valor por mês' error={errors.amount}>
        <MoneyInput
          accessibilityLabel='valor por mês, em reais'
          value={amount}
          editable={!busy}
          invalid={!!errors.amount}
          onChangeText={(text) => {
            setAmount(text);
            clearError('amount');
          }}
        />
      </FormField>

      <FormField label='descrição' error={errors.description}>
        <Input
          accessibilityLabel='descrição'
          placeholder='Ex.: Aluguel, Netflix, Salário'
          maxLength={200}
          value={description}
          editable={!busy}
          invalid={!!errors.description}
          onChangeText={(text) => {
            setDescription(text);
            clearError('description');
          }}
        />
      </FormField>

      <FormField label='categoria' error={errors.category}>
        <View className='gap-3'>
          {/* Sem a lista do servidor, ainda dá para usar as padrão ou criar uma */}
          {categories.isError && (
            <ErrorBox
              message='Não foi possível carregar suas categorias.'
              onRetry={() => categories.refetch()}
            />
          )}
          <CategorySelect
            allowNone
            options={categoryNames}
            archived={archived}
            value={category}
            invalid={!!errors.category}
            onChange={(name) => {
              setCategory(name);
              clearError('category');
            }}
          />
        </View>
      </FormField>

      <FormField
        label='todo dia'
        error={errors.day}
        hint='Nos meses mais curtos, entra no último dia.'
      >
        <Input
          accessibilityLabel='dia do mês'
          keyboardType='number-pad'
          inputMode='numeric'
          maxLength={2}
          value={day}
          editable={!busy}
          invalid={!!errors.day}
          onChangeText={(text) => {
            setDay(text);
            clearError('day');
          }}
        />
      </FormField>

      <FormField
        label='começa em'
        hint={startMonthHint(rule, startMonth, currentMonth)}
      >
        <ChipSelect
          options={startMonths.map((m) => ({
            value: m,
            label: shortMonthLabel(m),
          }))}
          value={startMonth}
          onChange={setStartMonth}
          accessibilityLabel='começa em'
        />
      </FormField>

      {mutation.error && (
        <ErrorBox message={saveErrorMessage(mutation.error)} />
      )}

      <View className='flex-row gap-3 pb-1 pr-1'>
        <Button
          variant='outline'
          size='lg'
          className='flex-1 px-4'
          disabled={busy}
          onPress={() => router.back()}
        >
          cancelar
        </Button>
        <Button
          size='lg'
          className='flex-1 px-4'
          disabled={busy}
          accessibilityState={{ disabled: busy, busy: saving }}
          onPress={submit}
        >
          {saving ? 'salvando...' : 'salvar'}
        </Button>
      </View>

      {rule && (
        <>
          {/* Separada de cancelar/salvar, para não ser tocada por engano */}
          <View className='border-t border-border-custom pb-1 pr-1 pt-5'>
            <Button
              variant='expense'
              className='self-start px-4'
              disabled={busy}
              onPress={() => {
                removal.reset();
                setConfirmingDelete(true);
              }}
            >
              <Icon icon={Trash2} tone='expense' />
              excluir recorrência
            </Button>
          </View>
          <ConfirmDialog
            open={confirmingDelete}
            title='Excluir recorrência'
            description='Novos lançamentos deixarão de ser gerados. As transações já criadas continuam no seu histórico.'
            detail={
              <TypeAmountDetail
                type={rule.type}
                description={rule.description}
                amount={rule.amount}
                note={`todo dia ${rule.dayOfMonth}`}
              />
            }
            loading={removal.isPending}
            error={removal.error ? saveErrorMessage(removal.error) : undefined}
            onConfirm={() => remove(rule.id)}
            onClose={() => setConfirmingDelete(false)}
          />
        </>
      )}
    </View>
  );
}

/**
 * Dica do início. Criar (ou editar uma regra que nunca lançou) no passado lança
 * os meses desde então; adiar o início de uma que já lançou pula os do meio.
 */
function startMonthHint(
  rule: RecurringRule | undefined,
  startMonth: string,
  currentMonth: string,
) {
  const last = rule?.lastGeneratedMonth;
  if (last) {
    return startMonth !== rule.startMonth && startMonth > addMonths(last, 1)
      ? 'Os meses entre o último lançamento e o novo início não serão lançados.'
      : undefined;
  }
  if (rule && !rule.active) return undefined;
  return startMonth < currentMonth
    ? 'Os meses desde então serão lançados agora, como pagos.'
    : undefined;
}

/** Quando a edição passa a valer (informativo, plano, como no web). */
function EffectiveNotice({ month }: { month: string | null }) {
  return (
    <View className='flex-row items-start gap-2 rounded-xl border-2 border-border-custom bg-surface p-3'>
      <View className='mt-0.5'>
        <Icon icon={Clock} tone='muted' size={16} />
      </View>
      <Text tone='muted' className='flex-1 text-xs font-medium leading-relaxed'>
        {month ? (
          <>
            A mudança vale a partir de{' '}
            <Text className='text-xs font-bold'>{longMonthLabel(month)}</Text>.
            O que já foi lançado fica como está.
          </>
        ) : (
          'Recorrência pausada: a mudança vale a partir do mês em que você retomar. O que já foi lançado fica como está.'
        )}
      </Text>
    </View>
  );
}
