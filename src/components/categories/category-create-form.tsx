import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import {
  CATEGORY_COLORS,
  CategoryBadge,
  DEFAULT_CATEGORY_COLOR,
} from '@/components/category-badge';
import { ChipSelect } from '@/components/chip-select';
import { ErrorBox } from '@/components/error-box';
import { FormField } from '@/components/form-field';
import { Input } from '@/components/input';
import { MoneyInput } from '@/components/money-input';
import { useToast } from '@/components/toast';
import { ApiError, createCategory, type CategoryInput } from '@/lib/api';
import { checkMoney, checkText, writeErrorMessage } from '@/lib/forms';
import { invalidateAfterWrite } from '@/lib/query-client';

type Field = 'name' | 'budget';
type Errors = Partial<Record<Field, string>>;

const COLOR_OPTIONS = CATEGORY_COLORS.map((c) => ({
  value: c.value,
  label: c.label,
  swatch: c.value,
}));

function isConflict(error: Error) {
  return error instanceof ApiError && error.status === 409;
}

export type CategoryCreateFormProps = {
  /** Avisa a tela que está salvando (para travar o fechar). */
  onSavingChange?: (saving: boolean) => void;
};

/**
 * Criar categoria (CategoryDialog do web): nome, cor e limite opcional. Com o
 * nome de uma arquivada, o servidor a reativa. Nome repetido (409) fica no
 * campo, com a tela aberta para trocar.
 */
export function CategoryCreateForm({
  onSavingChange,
}: CategoryCreateFormProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_CATEGORY_COLOR);
  const [budget, setBudget] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  const mutation = useMutation({
    mutationFn: (input: CategoryInput) => createCategory(input),
    onMutate: () => onSavingChange?.(true),
    onSettled: () => onSavingChange?.(false),
    onSuccess: ({ category, reactivated }) => {
      // Reativada: a cor nova vale para as transações antigas, que recarregam
      void invalidateAfterWrite('category');
      toast.show(
        'success',
        reactivated
          ? `Categoria "${category.name}" reativada. A cor nova vale também para as transações antigas.`
          : `Categoria "${category.name}" criada.`,
      );
    },
    onError: (error, input) => {
      if (isConflict(error)) {
        setErrors({ name: `Já existe uma categoria "${input.name}".` });
      }
    },
  });
  const saving = mutation.isPending;

  function clearError(field: Field) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit() {
    const nameCheck = checkText(name, {
      max: 50,
      empty: 'Informe o nome.',
    });
    // Opcional: vazio = sem limite
    const budgetCheck = budget.trim()
      ? checkMoney(budget)
      : ({ ok: true, value: null } as const);
    setErrors({
      name: nameCheck.ok ? undefined : nameCheck.error,
      budget: budgetCheck.ok ? undefined : budgetCheck.error,
    });
    if (!nameCheck.ok || !budgetCheck.ok) return;

    mutation.mutate(
      { name: nameCheck.value, color, budget: budgetCheck.value },
      // Aqui, e não no useMutation: não dispara se a tela já fechou
      { onSuccess: () => router.back() },
    );
  }

  return (
    <View className='gap-5'>
      {/* Prévia: o nome com a cor escolhida */}
      <View className='flex-row'>
        <CategoryBadge name={name.trim() || 'Nova categoria'} color={color} />
      </View>

      <FormField label='nome' error={errors.name}>
        <Input
          accessibilityLabel='nome da categoria'
          placeholder='Ex.: Mercado, Pets, Educação'
          maxLength={50}
          value={name}
          editable={!saving}
          invalid={!!errors.name}
          onChangeText={(text) => {
            setName(text);
            clearError('name');
          }}
        />
      </FormField>

      <FormField label='cor'>
        <ChipSelect
          options={COLOR_OPTIONS}
          value={color}
          onChange={setColor}
          accessibilityLabel='cor da categoria'
        />
      </FormField>

      <FormField
        label='quanto posso gastar por mês?'
        error={errors.budget}
        hint='Opcional. O limite vale para todos os meses.'
      >
        <MoneyInput
          accessibilityLabel='limite mensal, em reais'
          value={budget}
          editable={!saving}
          invalid={!!errors.budget}
          onChangeText={(text) => {
            setBudget(text);
            clearError('budget');
          }}
        />
      </FormField>

      {/* O 409 aparece no campo do nome */}
      {mutation.error && !isConflict(mutation.error) && (
        <ErrorBox message={writeErrorMessage(mutation.error)} />
      )}

      <View className='flex-row gap-3 pb-1 pr-1'>
        <Button
          variant='outline'
          size='lg'
          className='flex-1 px-4'
          disabled={saving}
          onPress={() => router.back()}
        >
          cancelar
        </Button>
        <Button
          size='lg'
          className='flex-1 px-4'
          disabled={saving}
          accessibilityState={{ disabled: saving, busy: saving }}
          onPress={submit}
        >
          {saving ? 'salvando...' : 'salvar'}
        </Button>
      </View>
    </View>
  );
}
