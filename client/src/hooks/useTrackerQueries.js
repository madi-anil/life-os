import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { TRACKER_DEFAULT_YEAR, computeMonthScore } from '@life-os/shared';
import { api } from '../api/client.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateYearMonth(dateISO) {
  if (typeof dateISO !== 'string' || !ISO_DATE_RE.test(dateISO)) return null;
  const year = Number(dateISO.slice(0, 4));
  const month = Number(dateISO.slice(5, 7));
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

function updateEntriesImmutable(entries, entryDate, areaKey, habitKey, done) {
  const baseEntries = entries && typeof entries === 'object' ? entries : {};
  const prevDay =
    baseEntries[entryDate] && typeof baseEntries[entryDate] === 'object'
      ? baseEntries[entryDate]
      : {};
  const prevArea =
    prevDay[areaKey] && typeof prevDay[areaKey] === 'object' ? prevDay[areaKey] : {};

  if (done) {
    return {
      ...baseEntries,
      [entryDate]: {
        ...prevDay,
        [areaKey]: {
          ...prevArea,
          [habitKey]: true,
        },
      },
    };
  }

  const nextArea = { ...prevArea };
  delete nextArea[habitKey];

  const nextDay = { ...prevDay };
  if (Object.keys(nextArea).length === 0) {
    delete nextDay[areaKey];
  } else {
    nextDay[areaKey] = nextArea;
  }

  const nextEntries = { ...baseEntries };
  if (Object.keys(nextDay).length === 0) {
    delete nextEntries[entryDate];
  } else {
    nextEntries[entryDate] = nextDay;
  }
  return nextEntries;
}

export function useTrackerMonth(year = TRACKER_DEFAULT_YEAR, month = 1, { enabled = true } = {}) {
  const safeYear = Number.isInteger(Number(year)) ? Number(year) : TRACKER_DEFAULT_YEAR;
  const safeMonth = Number.isInteger(Number(month)) ? Number(month) : 1;

  return useQuery({
    queryKey: ['tracker', 'month', safeYear, safeMonth],
    enabled: Boolean(enabled && safeMonth >= 1 && safeMonth <= 12),
    queryFn: ({ signal }) =>
      api.get(`/api/tracker/month?year=${encodeURIComponent(safeYear)}&month=${encodeURIComponent(safeMonth)}`, {
        signal,
      }),
  });
}

export function useTrackerYear(year = TRACKER_DEFAULT_YEAR, { enabled = true } = {}) {
  const safeYear = Number.isInteger(Number(year)) ? Number(year) : TRACKER_DEFAULT_YEAR;

  return useQuery({
    queryKey: ['tracker', 'year', safeYear],
    enabled: Boolean(enabled),
    queryFn: ({ signal }) =>
      api.get(`/api/tracker/year?year=${encodeURIComponent(safeYear)}`, { signal }),
  });
}

export function useToggleTrackerTick() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ entry_date, area_key, habit_key, done }) =>
      api.put('/api/tracker/tick', {
        entry_date,
        area_key,
        habit_key,
        done: Boolean(done),
      }),
    async onMutate(vars) {
      const ym = parseDateYearMonth(vars?.entry_date);
      if (!ym) return { ym: null, prevMonth: null, prevYear: null };

      const monthKey = ['tracker', 'month', ym.year, ym.month];
      const yearKey = ['tracker', 'year', ym.year];

      await Promise.all([
        qc.cancelQueries({ queryKey: monthKey }),
        qc.cancelQueries({ queryKey: yearKey }),
      ]);

      const prevMonth = qc.getQueryData(monthKey);
      const prevYear = qc.getQueryData(yearKey);

      if (prevMonth && prevMonth.config) {
        const nextEntries = updateEntriesImmutable(
          prevMonth.entries,
          vars.entry_date,
          vars.area_key,
          vars.habit_key,
          Boolean(vars.done),
        );
        const nextScore = computeMonthScore({
          year: ym.year,
          month: ym.month,
          entriesByDate: nextEntries,
          config: prevMonth.config,
          todayISO: prevMonth.today,
        });

        qc.setQueryData(monthKey, {
          ...prevMonth,
          entries: nextEntries,
          score: nextScore,
        });
      }

      return { ym, prevMonth, prevYear };
    },
    onError(err, _vars, ctx) {
      if (ctx?.ym) {
        if (ctx.prevMonth !== undefined) {
          qc.setQueryData(['tracker', 'month', ctx.ym.year, ctx.ym.month], ctx.prevMonth);
        }
        if (ctx.prevYear !== undefined) {
          qc.setQueryData(['tracker', 'year', ctx.ym.year], ctx.prevYear);
        }
      }
      toast.error(err?.message || 'Could not update habit tracker');
    },
    onSettled(_data, _err, vars) {
      const ym = parseDateYearMonth(vars?.entry_date);
      if (ym) {
        qc.invalidateQueries({ queryKey: ['tracker', 'month', ym.year, ym.month] });
        qc.invalidateQueries({ queryKey: ['tracker', 'year', ym.year] });
      } else {
        qc.invalidateQueries({ queryKey: ['tracker'] });
      }
    },
  });
}

export function useUpdateTrackerConfig() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ year = TRACKER_DEFAULT_YEAR, config }) =>
      api.put(`/api/tracker/config?year=${encodeURIComponent(year)}`, config),
    onSuccess(data, vars) {
      const targetYear = data?.year ?? vars?.year ?? TRACKER_DEFAULT_YEAR;
      qc.invalidateQueries({ queryKey: ['tracker', 'month', targetYear] });
      qc.invalidateQueries({ queryKey: ['tracker', 'year', targetYear] });
    },
  });
}
