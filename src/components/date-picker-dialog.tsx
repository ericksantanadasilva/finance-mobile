import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card, CardHeader } from '@/components/card';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatCalendarHeader, formatSpokenDate, todayISO } from '@/lib/dates';

export type DatePickerDialogProps = {
  /** Nome do campo (ex.: "prazo final"): título da faixa. */
  label: string;
  /** Dia inicial, "YYYY-MM-DD", ou null (nenhum escolhido ainda). */
  value: string | null;
  /** Dia escolhido no "ok", "YYYY-MM-DD". */
  onSelect: (value: string) => void;
  /** Fechado sem escolher (cancelar, X, voltar ou toque fora). */
  onDismiss: () => void;
  /**
   * Campo opcional: botão que deixa o campo vazio, com este rótulo (ex.: "sem
   * prazo"). Só aparece quando há valor para limpar.
   */
  clearLabel?: string;
  onClear?: () => void;
};

/**
 * Diálogo com o calendário próprio (no lugar do seletor nativo), aberto ao
 * montar; quem usa desmonta em onSelect/onDismiss/onClear. Mesma moldura do
 * ConfirmDialog: fundo escurecido e card adesivo, com o rótulo na faixa, a
 * data por extenso, o calendário e "cancelar"/"ok".
 */
export function DatePickerDialogView({
  label,
  value,
  onSelect,
  onDismiss,
  clearLabel,
  onClear,
}: DatePickerDialogProps) {
  // Rascunho: o campo só muda no "ok"
  const [draft, setDraft] = useState(value);
  // Trocar a key remonta o calendário, que abre no mês do rascunho: é assim
  // que o "hoje" volta ao mês atual (o mês à mostra é estado do Calendar)
  const [calendarKey, setCalendarKey] = useState(0);
  const today = todayISO();

  return (
    <Modal
      visible
      transparent
      animationType='fade'
      // O app é edge-to-edge: o fundo cobre também as barras do sistema
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onDismiss}
    >
      <View className='flex-1 items-center justify-center p-4'>
        {/* Fundo: tocar fora fecha (ignorado pelo leitor de tela, que usa o X) */}
        <Pressable
          className='absolute inset-0 bg-overlay'
          onPress={onDismiss}
          accessible={false}
        />
        <Card
          shadow='lg'
          accessibilityViewIsModal
          className='max-h-full w-full max-w-sm'
        >
          <CardHeader>
            <Text
              tone='band-foreground'
              accessibilityRole='header'
              className='shrink text-sm font-medium lowercase'
            >
              {label}
            </Text>
            <Button
              variant='ghost'
              size='icon'
              accessibilityLabel='fechar'
              onPress={onDismiss}
              // Margem negativa: o X de 40dp não engrossa a faixa
              className='-my-2 -mr-3'
            >
              <Icon icon={X} tone='band-foreground' />
            </Button>
          </CardHeader>

          {/* Rola só com a fonte grande ou o aparelho deitado; os botões ficam fixos */}
          <ScrollView
            className='shrink grow-0'
            // px-2: o calendário com 44dp por dia em 360dp e folga para a sombra
            contentContainerClassName='gap-3 px-2 pt-3 pb-1'
          >
            {/* min-h-11: o hitSlop do "hoje" só vale dentro da linha (Android) */}
            <View className='min-h-11 flex-row items-center gap-3 px-2'>
              <Text
                // Anuncia a data a cada dia tocado
                accessibilityLiveRegion='polite'
                tone={draft ? 'default' : 'muted'}
                // Quebra linha com a fonte grande, sem cortar
                className='flex-1 text-lg font-bold'
              >
                {draft ? formatCalendarHeader(draft) : 'escolha um dia'}
              </Text>
              <Pressable
                accessibilityRole='button'
                accessibilityLabel={`hoje, ${formatSpokenDate(today)}`}
                // Texto de ~20dp de altura: 12 acima e abaixo dão 44dp de toque
                hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                onPress={() => {
                  setDraft(today);
                  setCalendarKey((key) => key + 1);
                }}
                className='rounded-md active:opacity-60'
              >
                <Text tone='muted' className='text-sm font-medium'>
                  hoje
                </Text>
              </Pressable>
            </View>
            <Calendar key={calendarKey} value={draft} onChange={setDraft} />
          </ScrollView>

          <View className='gap-3 p-4 pt-3'>
            {clearLabel && onClear && value && (
              <Button variant='ghost' onPress={onClear}>
                {clearLabel}
              </Button>
            )}
            <View className='flex-row gap-3'>
              <Button
                variant='outline'
                className='flex-1 px-4'
                onPress={onDismiss}
              >
                cancelar
              </Button>
              <Button
                className='flex-1 px-4'
                disabled={!draft}
                onPress={() => draft && onSelect(draft)}
              >
                ok
              </Button>
            </View>
          </View>
        </Card>
      </View>
    </Modal>
  );
}
