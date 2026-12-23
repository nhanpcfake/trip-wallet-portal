import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { type CategorySpending, formatCompactVnd, formatVnd } from '@/domain';
import { CategoryIcon, resolveCategoryColor, resolveCategoryForeground } from './CategoryIcon';

interface CategoryChartProps {
  data: CategorySpending[];
}

function getChartFill(color: string): string {
  return resolveCategoryColor(color);
}

export function CategoryChart({ data }: CategoryChartProps) {
  if (data.length === 0) {
    return (
      <div className="rounded-tile border-2 border-dashed border-border bg-surface-subtle px-4 py-8 text-center text-sm font-medium text-muted-foreground">
        Chưa có dữ liệu chi tiêu để vẽ biểu đồ.
      </div>
    );
  }

  const useDonut = data.length <= 5;
  const chartData = data.map((item) => ({
    ...item,
    fill: getChartFill(item.color),
  }));

  return (
    <div data-testid={useDonut ? 'chart-donut' : 'chart-bar'} className="@container space-y-4">
      <div className="h-[230px] w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={200} minHeight={200}>
          {useDonut ? (
            <PieChart>
              <Pie
                data={chartData}
                dataKey="amount"
                nameKey="name"
                innerRadius={56}
                outerRadius={88}
                paddingAngle={3}
                stroke="none"
              >
                {chartData.map((entry) => (
                  <Cell key={entry.categoryId} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => [formatVnd(value), 'Đã chi']}
                contentStyle={{
                  borderRadius: 'var(--radius-tile-token)',
                  border: '2px solid var(--border)',
                  backgroundColor: 'var(--popover)',
                  color: 'var(--popover-foreground)',
                  boxShadow: 'var(--elevation-surface)',
                  fontSize: '12px',
                }}
              />
            </PieChart>
          ) : (
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: -10, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatCompactVnd(v)}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: number) => [formatVnd(value), 'Đã chi']}
                contentStyle={{
                  borderRadius: 'var(--radius-tile-token)',
                  border: '2px solid var(--border)',
                  backgroundColor: 'var(--popover)',
                  color: 'var(--popover-foreground)',
                  boxShadow: 'var(--elevation-surface)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="amount" radius={[10, 10, 0, 0]}>
                {chartData.map((entry) => (
                  <Cell key={entry.categoryId} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 gap-2 @min-[30rem]:grid-cols-2">
        {chartData.map((item) => (
          <div
            key={item.categoryId}
            className="flex items-center justify-between gap-2 rounded-tile border-2 border-tile-border bg-surface-subtle px-3 py-2 text-xs shadow-inset-tile"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-lg border-2 border-border"
                style={{
                  backgroundColor: item.fill,
                  color: resolveCategoryForeground(item.color),
                }}
              >
                <CategoryIcon name={item.icon} size={14} />
              </span>
              <span className="truncate font-semibold">{item.name}</span>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <span className="font-bold">{formatVnd(item.amount)}</span>
              <span className="ml-1 text-muted-foreground">({item.percentage}%)</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
