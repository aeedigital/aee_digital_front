import { getCadastroInfo } from "@/app/actions/cadastroInfo";
import { apiFetch, apiUrl } from "@/lib/api";
import { findQuestionByLabel } from "@/lib/coordinatorQuestions";
import { pickCurrentAnswer } from "@/lib/requiredAnswers";
import { Answer, Form } from "@/interfaces/form.interface";

export type RegionalComposition = {
  id: string;
  nome: string;
  pais: string;
  integradas: number;
  inscritas: number;
  pendentes: number;
  total: number;
};

export type CompositionTotals = {
  integradas: number;
  inscritas: number;
  pendentes: number;
  total: number;
};

type RegionalApi = {
  _id: string;
  NOME_REGIONAL?: string;
  PAIS?: string;
};

type CentroApi = {
  _id: string;
  REGIONAL?: string;
};

export function formatDateLabel(value?: string) {
  if (!value) return null;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

export function safePercent(value: number, total: number) {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

async function fetchJson<T>(path: string) {
  const response = await fetch(apiUrl(path), { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Falha ao buscar ${path} (${response.status})`);
  }
  return (await response.json()) as T;
}

export async function loadCompositionData() {
  const cadastroInfo = await getCadastroInfo();
  const startLabel = formatDateLabel(cadastroInfo?.start);
  const endLabel = formatDateLabel(cadastroInfo?.end);
  const periodLabel =
    startLabel || endLabel
      ? `${startLabel || "Início não definido"} até ${endLabel || "sem término"}`
      : null;

  const [regionaisResponse, formData] = await Promise.all([
    apiFetch("/regionais", { cache: "no-store" }),
    fetchJson<Form | Form[]>(`/forms/${cadastroInfo.formId}`),
  ]);

  if (!regionaisResponse.ok) {
    throw new Error(`Falha ao buscar regionais (${regionaisResponse.status})`);
  }

  const regionaisData = (await regionaisResponse.json()) as RegionalApi[];
  const form = (Array.isArray(formData) ? formData[0] : formData) as Form | undefined;
  const situacaoQuestion = findQuestionByLabel(form, "Situação");
  if (!situacaoQuestion) throw new Error('Pergunta "Situação" não encontrada no formulário');

  const [centros, situacaoAnswers] = await Promise.all([
    fetchJson<CentroApi[]>("/centros?fields=REGIONAL"),
    fetchJson<Answer[]>(
      `/answers?QUESTION_ID=${encodeURIComponent(situacaoQuestion._id)}`,
    ),
  ]);
  const answersByCentro = new Map<string, Answer[]>();
  situacaoAnswers.forEach((answer) => {
    const current = answersByCentro.get(answer.CENTRO_ID) || [];
    current.push(answer);
    answersByCentro.set(answer.CENTRO_ID, current);
  });
  const centrosByRegional = new Map<string, CentroApi[]>();
  centros.forEach((centro) => {
    if (!centro.REGIONAL) return;
    const current = centrosByRegional.get(centro.REGIONAL) || [];
    current.push(centro);
    centrosByRegional.set(centro.REGIONAL, current);
  });

  const composition = regionaisData
    .map((regional) => {
      const centros = centrosByRegional.get(regional._id) || [];
      const counters = {
        Integrada: 0,
        Inscrita: 0,
        Pendente: 0,
      };

      for (const centro of centros) {
        const situacao = pickCurrentAnswer(answersByCentro.get(centro._id) || [])?.ANSWER;
        const normalizedStatus =
          situacao === "Integrada" || situacao === "Inscrita" || situacao === "Pendente"
            ? situacao
            : null;

        if (normalizedStatus) {
          counters[normalizedStatus] += 1;
        }
      }

      const total = counters.Integrada + counters.Inscrita + counters.Pendente;

      return {
        id: regional._id,
        nome: regional.NOME_REGIONAL || "Regional sem nome",
        pais: regional.PAIS || "",
        integradas: counters.Integrada,
        inscritas: counters.Inscrita,
        pendentes: counters.Pendente,
        total,
      };
    })
    .sort((left, right) => {
      if (right.total !== left.total) return right.total - left.total;
      return left.nome.localeCompare(right.nome);
    });

  const totals = composition.reduce(
    (acc, regional) => {
      acc.integradas += regional.integradas;
      acc.inscritas += regional.inscritas;
      acc.pendentes += regional.pendentes;
      acc.total += regional.total;
      return acc;
    },
    { integradas: 0, inscritas: 0, pendentes: 0, total: 0 }
  );

  return {
    composition,
    periodLabel,
    totals,
    ranking: composition.slice(0, 5),
  };
}
