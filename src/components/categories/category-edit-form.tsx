import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Archive, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import {
  CATEGORY_COLORS,
  CategoryBadge,
  categoryColor,
} from '@/components/category-badge';
import { ChipSelect, type ChipOption } from '@/components/chip-select';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ErrorBox } from '@/components/error-box';
import { FormField } from '@/components/form-field';
import { Icon } from '@/components/icon';
import { MoneyInput } from '@/components/money-input';
import { Text } from '@/components/text';
import { useToast } from '@/components/toast';
import {
  ApiError,
  archiveCategory,
  updateCategory,
  type CategoryBudget,
  type CategoryUpdate,
} from '@/lib/api';
import { shortMonthLabel } from '@/lib/dashboard';
import { formatCurrency } from '@/lib/format';
import { checkMoney, formatMoneyInput, writeErrorMessage } from '@/lib/forms';
import {
  invalidateAfterWrite,
  queryClient,
  replaceListItem,
} from '@/lib/query-client';

export type CategoryEditFormProps = {
  category: CategoryBudget;
  /** Mês que a tela de Categorias mostra ("YYYY-MM"): o do gasto. */
  month: string;
  /** Avisa a tela que está salvando (para travar o fechar). */
  onSavingChange?: (saving: boolean) => void;
};

/** 404: arquivada (ex.: no web) ou apagada; o resto, a mensagem dos formulários. */
function saveErrorMessage(error: Error) {
  if (error instanceof ApiError && error.status === 404) {
    return 'Esta categoria foi arquivada ou não existe mais. Atualize a lista.';
  }
  return writeErrorMessage(error);
}

/** Texto da confirmação de arquivamento (o do web, com o caminho de volta). */
function archiveDescription(activeRecurringRules: number) {
  const base =
    'Ela sai das listas de escolha. As transações já registradas continuam com ela, e os relatórios não mudam.';
  const rules =
    activeRecurringRules === 0
      ? ''
      : activeRecurringRules === 1
        ? ' 1 recorrência ativa usa esta categoria e continua lançando com ela.'
        : ` ${activeRecurringRules} recorrências ativas usam esta categoria e continuam lançando com ela.`;
  return `${base}${rules} Para usar de novo, crie uma categoria com o mesmo nome.`;
}

/**
 * Chips de cor: a paleta e, antes dela, a cor atual quando está fora da
 * paleta (o web aceita qualquer cor), para poder mantê-la.
 */
function colorOptions(current: string): ChipOption<string>[] {
  const palette = CATEGORY_COLORS.map((c) => ({
    value: c.value,
    label: c.label,
    swatch: c.value,
  }));
  if (palette.some((c) => c.value === current)) return palette;
  return [
    { value: current, label: 'cor atual', swatch: categoryColor(current) },
    ...palette,
  ];
}

/**
 * Editar a categoria: limite mensal (definir/alterar pelo campo) e cor. Só o
 * que mudou é enviado. Remover o limite e arquivar são ações à parte, no fim,
 * com confirmação (campo vazio não remove o limite, como no contrato).
 */
export function CategoryEditForm({
  category,
  month,
  onSavingChange,
}: CategoryEditFormProps) {
  const toast = useToast();
  const hasBudget = !!category.budget;
  // Comparada em minúsculas: o servidor grava assim, mas cores antigas podem não estar
  const initialColor = category.color.toLowerCase();
  const [options] = useState(() => colorOptions(initialColor));
  const [color, setColor] = useState(initialColor);
  const [amount, setAmount] = useState(
    category.budget ? formatMoneyInput(category.budget) : '',
  );
  const [error, setError] = useState<string>();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);

  const mutation = useMutation({
    mutationFn: (changes: CategoryUpdate) =>
      updateCategory(category.id, changes, month),
    onMutate: () => onSavingChange?.(true),
    onSettled: () => onSavingChange?.(false),
    onSuccess: (updated, changes) => {
      // O card muda na hora; a recarga confirma (e atualiza os outros meses
      // e as telas que mostram a cor)
      replaceListItem(['categories', month], updated);
      void invalidateAfterWrite('category');
      toast.show('success', successMessage(changes));
    },
    onError: (error) => {
      // Arquivada em outro lugar: a lista recarrega sem ela
      if (error instanceof ApiError && error.status === 404) {
        void invalidateAfterWrite('category');
      }
    },
  });

  const archive = useMutation({
    mutationFn: () => archiveCategory(category.id),
    onMutate: () => onSavingChange?.(true),
    onSettled: () => onSavingChange?.(false),
    onSuccess: () => {
      // Sai da lista de todos os meses na hora; a recarga confirma
      queryClient.setQueriesData<CategoryBudget[]>(
        { queryKey: ['categories'] },
        (list) => list?.filter((c) => c.id !== category.id),
      );
      void invalidateAfterWrite('category');
      toast.show('success', `Categoria "${category.name}" arquivada.`);
    },
    onError: (error) => {
      // Já arquivada em outro lugar: a lista recarrega sem ela
      if (error instanceof ApiError && error.status === 404) {
        void invalidateAfterWrite('category');
      }
    },
  });

  const saving = mutation.isPending;
  const removing = saving && mutation.variables?.budget === null;
  // Qualquer envio trava o formulário inteiro
  const busy = saving || archive.isPending;

  function successMessage(changes: CategoryUpdate) {
    if (changes.color !== undefined)
      return `Categoria ${category.name} atualizada.`;
    if (changes.budget === null) return `Limite de ${category.name} removido.`;
    return `Limite de ${category.name} ${hasBudget ? 'alterado' : 'definido'}.`;
  }

  function submit() {
    const changes: CategoryUpdate = {};
    if (color !== initialColor) changes.color = color;

    // Sem limite, o campo é opcional; com limite, vazio não remove
    if (amount.trim() || hasBudget) {
      const check = checkMoney(amount);
      setError(check.ok ? undefined : check.error);
      if (!check.ok) return;
      if (check.value !== category.budget) changes.budget = check.value;
    } else {
      setError(undefined);
    }

    // Nada mudou: só fecha
    if (Object.keys(changes).length === 0) {
      router.back();
      return;
    }
    mutation.mutate(changes, {
      // Aqui, e não no useMutation: não dispara se a tela já fechou
      onSuccess: () => router.back(),
    });
  }

  function confirmArchive() {
    archive.mutate(undefined, {
      onSuccess: () => {
        setConfirmingArchive(false);
        router.back();
      },
    });
  }

  function remove() {
    mutation.mutate(
      { budget: null },
      {
        onSuccess: () => {
          setConfirmingRemove(false);
          router.back();
        },
      },
    );
  }

  return (
    <View className='gap-5'>
      {/* Prévia: o nome com a cor escolhida */}
      <View className='flex-row'>
        <CategoryBadge name={category.name} color={color} />
      </View>

      <FormField
        label='quanto posso gastar por mês?'
        error={error}
        hint={
          hasBudget
            ? 'O limite vale para todos os meses.'
            : 'Opcional. O limite vale para todos os meses.'
        }
      >
        <MoneyInput
          accessibilityLabel={`limite mensal de ${category.name}, em reais`}
          value={amount}
          editable={!busy}
          invalid={!!error}
          onChangeText={(text) => {
            setAmount(text);
            setError(undefined);
          }}
        />
      </FormField>

      <Text variant='value' tone='muted' className='text-sm font-medium'>
        Gasto em {shortMonthLabel(month)}: {formatCurrency(category.spent)}
      </Text>

      <FormField
        label='cor'
        hint='A cor nova vale também para as transações antigas.'
      >
        <ChipSelect
          options={options}
          value={color}
          onChange={setColor}
          accessibilityLabel={`cor de ${category.name}`}
        />
      </FormField>

      {/* O erro da remoção aparece no diálogo; o do arquivamento, no dele */}
      {mutation.error && !confirmingRemove && (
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
          accessibilityState={{ disabled: busy, busy: saving && !removing }}
          onPress={submit}
        >
          {saving && !removing ? 'salvando...' : 'salvar'}
        </Button>
      </View>

      {/* Separadas de cancelar/salvar, para não serem tocadas por engano */}
      <View className='flex-row flex-wrap gap-3 border-t border-border-custom pb-1 pr-1 pt-5'>
        {hasBudget && (
          <Button
            variant='expense'
            className='px-4'
            disabled={busy}
            onPress={() => {
              mutation.reset();
              setConfirmingRemove(true);
            }}
          >
            <Icon icon={Trash2} tone='expense' />
            remover limite
          </Button>
        )}
        <Button
          variant='warning'
          className='px-4'
          disabled={busy}
          onPress={() => {
            archive.reset();
            setConfirmingArchive(true);
          }}
        >
          <Icon icon={Archive} tone='warning' />
          arquivar categoria
        </Button>
      </View>

      <ConfirmDialog
        open={confirmingArchive}
        variant='warning'
        title={`Arquivar "${category.name}"?`}
        description={archiveDescription(category.activeRecurringRules)}
        detail={
          <View className='flex-row rounded-xl border border-border-custom p-3'>
            <View className='shrink'>
              <CategoryBadge name={category.name} color={category.color} />
            </View>
          </View>
        }
        confirmLabel='arquivar'
        confirmingLabel='arquivando...'
        loading={archive.isPending}
        error={archive.error ? saveErrorMessage(archive.error) : undefined}
        onConfirm={confirmArchive}
        onClose={() => setConfirmingArchive(false)}
      />

      {hasBudget && (
        <ConfirmDialog
          open={confirmingRemove}
          title='Remover limite'
          description='Os gastos continuam registrados; a categoria só deixa de ter limite e alertas.'
          detail={
            <View className='flex-row flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border-custom p-3'>
              <View className='shrink'>
                <CategoryBadge name={category.name} color={category.color} />
              </View>
              <Text variant='value' className='text-sm font-bold'>
                limite de {formatCurrency(category.budget ?? 0)}
              </Text>
            </View>
          }
          confirmLabel='remover'
          confirmingLabel='removendo...'
          loading={removing}
          error={
            mutation.error && mutation.variables?.budget === null
              ? saveErrorMessage(mutation.error)
              : undefined
          }
          onConfirm={remove}
          onClose={() => setConfirmingRemove(false)}
        />
      )}
    </View>
  );
}
