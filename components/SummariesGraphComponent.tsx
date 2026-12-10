"use client";

import { useCallback, useEffect, useState } from "react";
import { Line, Bar } from "react-chartjs-2";
import { apiUrl } from "@/lib/api";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  BarElement
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";

// Registra os componentes do Chart.js
ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Title, Tooltip, Legend, BarElement, ChartDataLabels);

const EXCLUDED_REGIONAL_IDS = ["670db855de561168547206da"];

interface SummariesGraphProps {
  startDate: string; // Data no formato brasileiro "dd/mm/yyyy"
  endDate: string;   // Data no formato brasileiro "dd/mm/yyyy"
  regionais?: Array<{
    _id?: string;
    id?: string;
    centrosCount?: number;
    finalizadosCount?: number;
  }>;
}

// Função para converter datas do formato brasileiro (dd/mm/yyyy) para ISO (yyyy-mm-dd)
function convertDateToISO(date: string): string {
  const [day, month, year] = date.split("/").map(Number);
  return new Date(year, month - 1, day).toISOString().split("T")[0];
}

// Função para gerar intervalo de datas
function generateDateRange(start: string, end: string): string[] {
  const startDate = new Date(convertDateToISO(start));
  const endDate = new Date(convertDateToISO(end));
  const dates: string[] = [];
  const currentDate = new Date(startDate);
  while (currentDate <= endDate) {
    dates.push(currentDate.toISOString().split("T")[0]); // Formato "yyyy-mm-dd"
    currentDate.setDate(currentDate.getDate() + 1); // Incrementa um dia
  }
  return dates;
}

type ProjectionResponse = {
  found: boolean;
  totals: { respondingCenters: number };
  dailyActivity?: Record<string, number>;
};

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: "top" as const },
    title: { display: true, text: "Eventos por Dia" },
  },
  scales: {
    x: { title: { display: true, text: "Dias" }, ticks: { maxTicksLimit: 10, autoSkip: true } },
    y: { title: { display: true, text: "Quantidade de Eventos" }, beginAtZero: true },
  },
};

const barOptions = {
  responsive: true,
  plugins: {
    legend: { display: true },
    title: { display: true, text: "Porcentagem de Respostas Pendentes" },
    datalabels: {
      anchor: "end" as const,
      align: "end" as const,
      formatter: (value: number) => `${value.toFixed(1)}%`,
      color: "black",
      font: {
        weight: "bold" as const,
      },
    },
  },
  scales: {
    y: { beginAtZero: true, max: 100, ticks: { callback: function (value: number | string) { return `${value}%`; } } },
  },
};

const SummariesGraphComponent: React.FC<SummariesGraphProps> = ({ startDate, endDate, regionais = [] }) => {
  const [chartData, setChartData] = useState<any>(null);
  const [chartDataBar, setChartDataBar] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Função para buscar os dados da API
  const fetchData = useCallback(async () => {
    try {
      console.log("Buscando dados para o gráfico com datas:", { startDate, endDate });

      // Converter datas do formato brasileiro para ISO
      const convertDateToISOFormat = (date: string): string => {
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
          const [d, m, y] = date.split("/");
          return `${y}-${m}-${d}`;
        }
        return date;
      };

      const dateFromISO = convertDateToISOFormat(startDate);
      const dateToISO = convertDateToISOFormat(endDate);

      const params = new URLSearchParams();
      params.append("from", dateFromISO);
      params.append("to", dateToISO);
      const query = params.toString();
      const [globalResponse, ...excludedResponses] = await Promise.all([
        fetch(apiUrl(`/dashboard-projections/global?${query}`)),
        ...EXCLUDED_REGIONAL_IDS.map((regionalId) =>
          fetch(apiUrl(`/dashboard-projections/regions/${regionalId}?${query}`)),
        ),
      ]);
      if (!globalResponse.ok) throw new Error(`Erro ao buscar projeção global (${globalResponse.status})`);
      const global = (await globalResponse.json()) as ProjectionResponse;
      const excluded = await Promise.all(
        excludedResponses.filter((response) => response.ok).map((response) => response.json() as Promise<ProjectionResponse>),
      );
      const adjustedEventsByDay = { ...(global.dailyActivity || {}) };
      excluded.forEach((projection) => {
        Object.entries(projection.dailyActivity || {}).forEach(([date, count]) => {
          adjustedEventsByDay[date] = Math.max(0, (adjustedEventsByDay[date] || 0) - count);
        });
      });
      const excludedIds = new Set(EXCLUDED_REGIONAL_IDS);
      const includedRegionais = regionais.filter(
        (regional) => !excludedIds.has(regional._id || regional.id || ''),
      );
      const adjustedTotalCentros = includedRegionais.reduce(
        (total, regional) => total + Number(regional.centrosCount || 0),
        0,
      );
      const adjustedRespondedCount = includedRegionais.reduce(
        (total, regional) => total + Number(regional.finalizadosCount || 0),
        0,
      );

      // Gerar intervalo de datas para preencher os gaps
      const allDates = generateDateRange(startDate, endDate);
      const filledData = allDates.map((date) => adjustedEventsByDay[date] || 0);

      setChartData({
        labels: allDates,
        datasets: [
          {
            label: "Eventos por Dia",
            data: filledData,
            borderColor: "rgba(75, 192, 192, 1)",
            backgroundColor: "rgba(75, 192, 192, 0.2)",
            tension: 0.2,
            pointRadius: 2,
            fill: false,
          },
        ],
      });

      const pendenteRaw =
        adjustedTotalCentros > 0
          ? 100 - (adjustedRespondedCount / adjustedTotalCentros) * 100
          : 0;
      const pendente = Math.min(100, Math.max(0, pendenteRaw));

      setChartDataBar({
        labels: ["Faltando", "Respondido"],
        datasets: [
          {
            label: "Centros",
            data: [pendente, 100 - pendente],
            backgroundColor: ["rgba(255, 99, 132, 0.5)", "rgba(75, 192, 192, 0.5)"],
            borderColor: ["rgba(255, 99, 132, 1)", "rgba(75, 192, 192, 1)"],
            borderWidth: 1,
          },
        ],
      });

    } catch (err) {
      console.error("Erro ao criar gráfico:", err);
      setError("Erro ao carregar os dados.");
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, regionais]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) return <p>Carregando...</p>;
  if (error) return <p style={{ color: "red", fontWeight: "bold" }}>{error}</p>;

  return (
    <div className="p-4 w-full">
      <h2 className="text-xl font-bold mb-4">Gráficos</h2>
      <div className="flex flex-col md:flex-row gap-4">
        <div className="w-full md:w-1/2" style={{ height: "350px" }}>
          {chartData ? <Line data={chartData} options={chartOptions} /> : <p>Nenhum dado disponível.</p>}
        </div>
        <div className="w-full md:w-1/2" style={{ height: "350px" }}>
          {chartDataBar ? <Bar data={chartDataBar} options={barOptions} /> : <p>Nenhum dado disponível.</p>}
        </div>
      </div>
    </div>
  );
};

export default SummariesGraphComponent;
