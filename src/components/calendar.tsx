import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import {
  addMonths,
  formatMonthYear,
  formatSpokenDate,
  monthGrid,
  todayISO,
  WEEKDAY_INITIALS,
} from '@/lib/dates';
import { useHardShadow } from '@/lib/hard-shadow';

export type CalendarProps = {
  /** Dia escolhido, "YYYY-MM-DD", ou null (nenhum). */
  value: string | null;
  onChange: (day: string) => void;
};

/**
 * Calendário do mês (Calendar do web), semana começando no domingo:
 * escolhido adesivo como o chip ativo do ChipSelect, hoje com contorno ink.
 * Abre no mês do valor (ou no de hoje) e as setas trocam o mês.
 *
 * Cada dia ocupa a coluna inteira (1/7 da largura, quadrado). Quem usa deixa
 * ao menos 4px de folga à direita e embaixo para a sombra do escolhido; com
 * px-2 num card de 328px (360dp menos o p-4 do diálogo), o dia tem 44dp.
 */
export function Calendar({ value, onChange }: CalendarProps) {
  const today = todayISO();
  const [month, setMonth] = useState((value ?? today).slice(0, 7));
  // Mesma sombra do Button (md), para o escolhido bater com o chip ativo
  const selectedShadow = useHardShadow('md');

  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <View className='gap-2'>
      <View className='flex-row items-center justify-between gap-2'>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={`mês anterior, ${formatMonthYear(previous)}`}
          onPress={() => setMonth(previous)}
        >
          <Icon icon={ChevronLeft} tone='muted' size={20} />
        </Button>
        <Text
          // Anuncia o mês novo quando as setas o trocam
          accessibilityLiveRegion='polite'
          className='shrink text-center text-sm font-bold lowercase'
        >
          {formatMonthYear(month)}
        </Text>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={`próximo mês, ${formatMonthYear(next)}`}
          onPress={() => setMonth(next)}
        >
          <Icon icon={ChevronRight} tone='muted' size={20} />
        </Button>
      </View>

      {/* Escondida do leitor de tela: o rótulo de cada dia já diz o dia da semana */}
      <View
        className='flex-row'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
      >
        {WEEKDAY_INITIALS.map((initial, i) => (
          <Text
            key={i}
            tone='muted'
            maxFontSizeMultiplier={1.5}
            className='flex-1 text-center text-xs font-medium'
          >
            {initial}
          </Text>
        ))}
      </View>

      <View>
        {monthGrid(month).map((week) => (
          <View key={week.find(Boolean)} className='flex-row'>
            {week.map((day, i) =>
              day ? (
                <Day
                  key={day}
                  day={day}
                  selected={day === value}
                  isToday={day === today}
                  selectedShadow={selectedShadow}
                  onPress={() => onChange(day)}
                />
              ) : (
                <View key={i} className='aspect-square flex-1' />
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

type DayProps = {
  day: string;
  selected: boolean;
  isToday: boolean;
  selectedShadow: ReturnType<typeof useHardShadow>;
  onPress: () => void;
};

function Day({ day, selected, isToday, selectedShadow, onPress }: DayProps) {
  let container = 'border-transparent active:bg-surface-muted';
  if (selected) container = 'border-ink bg-surface';
  else if (isToday) container = 'border-ink active:bg-surface-muted';

  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={`${formatSpokenDate(day)}${isToday ? ', hoje' : ''}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      // O quadrado inteiro é a área de toque
      className={`aspect-square flex-1 items-center justify-center rounded-xl border-2 ${container}`}
      style={selected ? selectedShadow : undefined}
    >
      <Text
        variant='value'
        // A grade tem largura fixa: acima de 1,5x o "22" não cabe no quadrado
        maxFontSizeMultiplier={1.5}
        className={`text-sm ${selected || isToday ? 'font-bold' : 'font-medium'}`}
      >
        {Number(day.slice(8))}
      </Text>
    </Pressable>
  );
}
