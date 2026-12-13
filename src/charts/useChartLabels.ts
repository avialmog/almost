import { useTranslation } from 'react-i18next'
import type { ChartLabels } from './LineChart'

/**
 * The chart's own words, from the shared locale files.
 *
 * These belong with the site chrome rather than with a lesson: "Show the numbers" is the same
 * string on all fourteen pages, and a per-lesson copy of it is fourteen chances for one of them
 * to drift. A lesson passes the result straight to the chart.
 */
export function useChartLabels(): ChartLabels {
  const { t } = useTranslation()
  return {
    showTable: t('chart.showTable'),
    hideTable: t('chart.hideTable'),
    tableCaption: t('chart.tableCaption'),
    seriesColumn: t('chart.seriesColumn'),
    noData: t('chart.noData'),
    undrawable: t('chart.undrawable'),
  }
}
