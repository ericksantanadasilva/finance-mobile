import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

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

// Anos oferecidos em volta do atual (prazos de meta distantes, compras antigas)
const YEARS_BEFORE = 20;
const YEARS_AFTER = 30;

// Altura da lista de anos: a da grade com 6 semanas (letras + 6 × 44dp), para
// a troca entre dias e anos não mexer no tamanho do diálogo
const YEAR_LIST_HEIGHT = 288;

export type CalendarProps = {
  /** Dia escolhido, "YYYY-MM-DD", ou null (nenhum). */
  value: string | null;
  onChange: (day: string) => void;
};

/**
 * Calendário do mês (Calendar do web), semana começando no domingo:
 * escolhido adesivo como o chip ativo do ChipSelect, hoje com contorno ink.
 * Abre no mês do valor (ou no de hoje); as setas trocam o mês e o título abre
 * a lista de anos.
 *
 * Cada dia ocupa a coluna inteira (1/7 da largura, quadrado). Quem usa deixa
 * ao menos 4px de folga à direita e embaixo para a sombra do escolhido; com
 * px-2 num card de 328px (360dp menos o p-4 do diálogo), o dia tem 44dp.
 */
export function Calendar({ value, onChange }: CalendarProps) {
  const today = todayISO();
  const [month, setMonth] = useState((value ?? today).slice(0, 7));
  const [choosingYear, setChoosingYear] = useState(false);
  // Mesma sombra do Button (md), para o escolhido bater com o chip ativo
  const selectedShadow = useHardShadow('md');

  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  const monthLabel = formatMonthYear(month);

  return (
    <View className='gap-2'>
      <View className='flex-row items-center justify-between gap-2'>
        {choosingYear ? (
          // Mesma largura da seta, para o título não pular de lugar
          <View className='size-10' />
        ) : (
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={`mês anterior, ${formatMonthYear(previous)}`}
            onPress={() => setMonth(previous)}
          >
            <Icon icon={ChevronLeft} tone='muted' size={20} />
          </Button>
        )}
        {/* Pressable em vez do Button: a altura do Button é fixa e o título
            precisa quebrar linha com a fonte grande */}
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={
            choosingYear
              ? `voltar aos dias de ${monthLabel}`
              : `${monthLabel}, escolher ano`
          }
          accessibilityState={{ expanded: choosingYear }}
          // Anuncia o mês novo quando as setas o trocam
          accessibilityLiveRegion='polite'
          onPress={() => setChoosingYear((open) => !open)}
          className='min-h-10 shrink flex-row items-center gap-1 rounded-xl px-3 active:bg-surface-muted'
        >
          <Text className='shrink text-center text-sm font-bold lowercase'>
            {monthLabel}
          </Text>
          <Icon icon={choosingYear ? ChevronUp : ChevronDown} tone='muted' />
        </Pressable>
        {choosingYear ? (
          <View className='size-10' />
        ) : (
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={`próximo mês, ${formatMonthYear(next)}`}
            onPress={() => setMonth(next)}
          >
            <Icon icon={ChevronRight} tone='muted' size={20} />
          </Button>
        )}
      </View>

      {choosingYear ? (
        <YearList
          year={Number(month.slice(0, 4))}
          currentYear={Number(today.slice(0, 4))}
          onSelect={(year) => {
            setMonth(`${year}${month.slice(4)}`);
            setChoosingYear(false);
          }}
        />
      ) : (
        <>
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
        </>
      )}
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

type YearListProps = {
  /** Ano do mês à mostra (o escolhido na lista). */
  year: number;
  currentYear: number;
  onSelect: (year: number) => void;
};

/**
 * Anos em 3 colunas, do atual − 20 ao atual + 30 (mais o ano à mostra, se
 * estiver fora). Abre rolada até o escolhido. Escolhido adesivo, os outros
 * planos, como nos dias.
 */
function YearList({ year, currentYear, onSelect }: YearListProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Só ao abrir: depois, quem rola é a pessoa
  const scrolled = useRef(false);

  const first = Math.min(year, currentYear - YEARS_BEFORE);
  const last = Math.max(year, currentYear + YEARS_AFTER);
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  return (
    <ScrollView
      ref={scrollRef}
      style={{ height: YEAR_LIST_HEIGHT }}
      accessibilityRole='radiogroup'
      accessibilityLabel='ano'
      // pb/pr: espaço para a sombra do ano escolhido não ser cortada
      contentContainerClassName='flex-row flex-wrap pb-1 pr-1'
    >
      {years.map((y) => {
        const selected = y === year;
        return (
          <View
            key={y}
            className='w-1/3 p-1'
            onLayout={
              selected
                ? (event) => {
                    if (scrolled.current) return;
                    scrolled.current = true;
                    // Escolhido no meio da lista à mostra
                    const { y: top, height } = event.nativeEvent.layout;
                    scrollRef.current?.scrollTo({
                      y: Math.max(0, top - (YEAR_LIST_HEIGHT - height) / 2),
                      animated: false,
                    });
                  }
                : undefined
            }
          >
            <Button
              variant={selected ? 'default' : 'ghost'}
              accessibilityRole='radio'
              accessibilityLabel={`${y}${y === currentYear ? ', ano atual' : ''}`}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onSelect(y)}
            >
              {String(y)}
            </Button>
          </View>
        );
      })}
    </ScrollView>
  );
}
