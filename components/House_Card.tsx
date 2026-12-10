import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiCheckCircle } from "react-icons/fi";

import { Quiz, Question, Answer, Summary, QuestionAnswer } from '@/interfaces/form.interface';
import { useRouter } from 'next/navigation';
import { Centro } from '@/interfaces/centro.interface';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import FormInput from './FormInput';
import { QuestionComponent } from './QuestionComponent';
import { AcoesCoordenadorCentro } from '@components/AcoesCoordenadorCentro';
import { apiUrl } from '@/lib/api';
import { isRequiredAnswerFilled, pickCurrentAnswer } from '@/lib/requiredAnswers';
import { normalizeSummaries, pickLatestSummary } from '@/lib/summaries';
import { getCoordinatorQuestionsFromAnswers } from '@/lib/coordinatorQuestions';

interface CardProps {
  centro: Centro;
  avaliacao_question: Question;
  coordenador_questions: Question[];
  required_questions?: string[];
  form: any;
  summaries: Summary[];
  answers?: Answer[];
}

const House_Card: React.FC<CardProps> = ({
  centro,
  avaliacao_question,
  coordenador_questions,
  form,
  summaries,
  answers,
}) => {

  // cache por centro para evitar múltiplas chamadas /answers
  const answersCache = useMemo(() => {
    if (typeof window === "undefined") return new Map<string, Promise<Answer[]>>();
    const key = "__answersCache__";
    // @ts-ignore
    if (!window[key]) {
      // @ts-ignore
      window[key] = new Map<string, Promise<Answer[]>>();
    }
    // @ts-ignore
    return window[key] as Map<string, Promise<Answer[]>>;
  }, []);

  const router = useRouter();

  const [allAnswers, setAllAnswers] = useState<Answer[]>([]);
  const [answersLoaded, setAnswersLoaded] = useState(Boolean(answers));
  const [loadingAnswers, setLoadingAnswers] = useState(false);
  const [answersError, setAnswersError] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<string>('');
  const [questoesCoordenador, setQuestoesCoordenador] = useState<QuestionAnswer[]>([]);
  const [perguntasFaltantes, setPerguntasFaltantes] = useState<string[]>([]);
  const [backgroundColor, setBackgroundColor] = useState<string>('bg-white');
  const [notMetCriterias, setNotMetCriterias] = useState<string[]>([]);
  const [finalizou, setFinalizou] = useState<boolean>(false);
  const normalizedSummaries = useMemo(() => normalizeSummaries(summaries), [summaries]);
  const requiredQuestions = useMemo(() => {
    if (!form) return [];
    const req: Question[] = [];
    form.PAGES?.forEach((quiz: { QUIZES: Quiz[] }) => {
      quiz.QUIZES?.forEach((group) => {
        group.QUESTIONS?.forEach((questionGroup) => {
          questionGroup.GROUP?.forEach((q: Question) => {
            if (q.IS_REQUIRED) {
              req.push(q);
            }
          });
        });
      });
    });
    return req;
  }, [form]);

  // Respostas só são buscadas quando o coordenador abre os detalhes do card.
  useEffect(() => {
    if (answers) {
      setAllAnswers(answers);
      setAnswersLoaded(true);
      answersCache.set(centro._id, Promise.resolve(answers));
    }
  }, [centro?._id, answers, answersCache]);

  const loadAnswers = useCallback(async () => {
    if (!centro?._id || loadingAnswers) return;
    setLoadingAnswers(true);
    setAnswersError(null);
    try {
      if (!answersCache.has(centro._id)) {
        const promise = fetch(apiUrl(`/centros/${centro._id}/answers`)).then(
          async (response) => {
            if (!response.ok) throw new Error(`Falha ao carregar respostas (${response.status})`);
            return response.json();
          },
        );
        answersCache.set(centro._id, promise);
      }
      const data = await answersCache.get(centro._id);
      setAllAnswers(Array.isArray(data) ? data : []);
      setAnswersLoaded(true);
    } catch (error) {
      answersCache.delete(centro._id);
      setAnswersError(error instanceof Error ? error.message : 'Falha ao carregar respostas');
    } finally {
      setLoadingAnswers(false);
    }
  }, [answersCache, centro?._id, loadingAnswers]);

  // Mantém cache sincronizado após edições locais
  useEffect(() => {
    if (!centro?._id || !answersLoaded) return;
    answersCache.set(centro._id, Promise.resolve(allAnswers));
  }, [allAnswers, centro?._id, answersCache, answersLoaded]);

  // 2. Assim que tivermos todas as respostas, define situacao e preenche questões do coordenador
  useEffect(() => {

    // A) Define a situacao
    const answerAvaliacao = allAnswers.find(
      (ans) => ans.QUESTION_ID === avaliacao_question?._id
    );
    setSituacao(answerAvaliacao?.ANSWER || '');

    // B) Preenche questoesCoordenador
    const coordenadorQAs = getCoordinatorQuestionsFromAnswers(form, allAnswers);

    setQuestoesCoordenador(
      coordenadorQAs.length
        ? coordenadorQAs
        : coordenador_questions.map((question) => ({
            question,
            answer: allAnswers.find((ans) => ans.QUESTION_ID === question._id),
          }))
    );
  }, [allAnswers, avaliacao_question, coordenador_questions, form]);

  // 3. Verifica quais perguntas obrigatórias não foram respondidas
  useEffect(() => {
    if (!requiredQuestions.length) return;

    const answersByQuestionId = allAnswers.reduce<Record<string, Answer[]>>((acc, answer) => {
      if (!answer.QUESTION_ID) return acc;
      if (!acc[answer.QUESTION_ID]) {
        acc[answer.QUESTION_ID] = [];
      }
      acc[answer.QUESTION_ID].push(answer);
      return acc;
    }, {});

    const notAnswered = requiredQuestions.filter((rq) => {
      const currentAnswer = pickCurrentAnswer(answersByQuestionId[rq._id] || []);
      return !isRequiredAnswerFilled(currentAnswer);
    });

    setPerguntasFaltantes(notAnswered.map((q) => q.QUESTION));
  }, [allAnswers, requiredQuestions]);

  // Define a cor do Card com base no percentual de questões do coordenador
  const getBackgroundColor = useCallback(() => {
    if (!answersLoaded) {
      if (!normalizedSummaries.length) return 'bg-red-50';
      return pickLatestSummary(normalizedSummaries)?.validatedByCoordAt
        ? 'bg-green-50'
        : 'bg-yellow-50';
    }
    if (!questoesCoordenador || questoesCoordenador.length === 0) {
      return 'bg-white';
    }

    if (finalizou) {
      setNotMetCriterias([]);
      return 'bg-green-200';
    }

    let questions = questoesCoordenador.length;
    let answered = 0;

    questoesCoordenador.forEach(({ answer }) => {
      if (answer?.ANSWER?.trim()) {
        answered++;
      }
    });

    const percentage = (answered / questions) * 100;

    const criteria: any[] = []

    const finalizouCriteria = {
      name: "Presidente finalizar a avaliação",
      method: () => {
        return normalizedSummaries.length > 0;
      }
    }

    const coordResponseCriteria = {
      name: "Coordenador responder as perguntas",
      method: () => {
        return percentage === 100;
      }
    }

    const analysisCriteria = {
      name: "Coordenador finalizar análise",
      method: () => {
        if (normalizedSummaries.length === 0) {
          return false;
        }
        const lastSummary = pickLatestSummary(normalizedSummaries);
        return Boolean(lastSummary?.validatedByCoordAt);
      }
    }

    criteria.push(finalizouCriteria)
    criteria.push(coordResponseCriteria)
    criteria.push(analysisCriteria)


    let criteriasMet = [];
    let notMetCriterias = [];

    for (let i = 0; i < criteria.length; i++) {
      if (criteria[i].method()) {
        criteriasMet.push(criteria[i].name)
      } else {
        notMetCriterias.push(criteria[i].name)
      }
    }

    setNotMetCriterias(notMetCriterias)

    const debugResumo =
      typeof window !== "undefined" &&
      (new URLSearchParams(window.location.search).get("debugResumo") === "1" ||
        window.localStorage.getItem("debugResumo") === "1");

    if (debugResumo && notMetCriterias.includes("Presidente finalizar a avaliação") && normalizedSummaries.length === 0) {
      console.warn("[House_Card][debugResumo] Pendência do presidente sem summaries normalizados", {
        centroId: centro._id,
        centro: centro.NOME_CURTO || centro.NOME_CENTRO,
        summariesRecebidos: summaries,
        summariesNormalizadosCount: normalizedSummaries.length,
      });
    }

    if (criteriasMet.length === criteria.length) {
      return 'bg-green-200';
    } else if (criteriasMet.length > 0) {
      return 'bg-yellow-200';
    } else {
      return 'bg-red-200';
    }

  }, [answersLoaded, questoesCoordenador, normalizedSummaries, finalizou, centro.NOME_CURTO, centro._id, centro.NOME_CENTRO, summaries]);

  useEffect(() => {
    setBackgroundColor(getBackgroundColor());
  }, [getBackgroundColor]);

  const handleCardClick = () => {
    router.push(`/cadastro?centroId=${centro._id}`);
  };

  const handleHistoryClick = () => {
    router.push(`/cadastro/historico?centroId=${centro._id}`);
  };

  const handleAnswerChange = (
    questionId: string,
    answerId: string | null,
    newAnswer: Answer
  ) => {
    setQuestoesCoordenador((prev) => {
      const existingAnswers = prev.find((qa) => qa.question._id === questionId && qa.answer?._id === answerId);

      if (existingAnswers) {
        return prev.map((qa) => {
          if (qa.answer?._id === answerId) {
            return { ...qa, answer: newAnswer };
          }
          return qa;
        })
      }
      else {

        const questionToChange = prev.find((qa) => qa.question._id === questionId);
        if (!questionToChange) {
          console.warn('Questão não encontrada');
          return prev;
        } else {
          questionToChange.answer = newAnswer;
        }
      }
      return prev;

    }
    );

  };

  const onInputChange = () => {
    // ...
  };

  return (
    <Card className={`m-2 w-72 border border-gray-300 rounded-lg shadow-md p-4 ${backgroundColor}`}>
      <CardHeader className="p-0 mb-3">
        <CardTitle className="text-base font-semibold leading-snug">{centro.NOME_CENTRO}</CardTitle>
        <CardDescription className="text-sm text-gray-700">{centro.NOME_CURTO || "—"}</CardDescription>
      </CardHeader>

      <CardContent className="p-0 space-y-3">
        {!answersLoaded && (
          <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
            <p className="mb-2">Os detalhes são carregados somente quando necessários.</p>
            <button
              type="button"
              onClick={loadAnswers}
              disabled={loadingAnswers}
              className="rounded bg-blue-600 px-3 py-2 font-medium text-white disabled:bg-blue-300"
            >
              {loadingAnswers ? 'Carregando detalhes...' : 'Carregar detalhes'}
            </button>
            {answersError && <p className="mt-2 text-red-700">{answersError}</p>}
          </div>
        )}

        {answersLoaded && (
          <>
        <div>
          <p className="font-semibold mb-1">Avaliação:</p>
          <FormInput
            type="text"
            isDisabled
            name="situacao"
            value={situacao}
            onChange={onInputChange}
            options={avaliacao_question?.PRESET_VALUES}
          />
        </div>

        <div>
          <p className="font-semibold mb-1">Perguntas do coordenador</p>
          {questoesCoordenador.length === 0 ? (
            <p className="text-sm text-gray-700">Nenhuma pergunta configurada.</p>
          ) : (
            questoesCoordenador.map((questionAnswered, index) => (
              <div key={`${questionAnswered.question?._id || index}-${index}`} className="mt-2">
                <QuestionComponent
                  centroId={centro._id}
                  answer={
                    questionAnswered.answer || {
                      _id: '',
                      QUESTION_ID: '',
                      ANSWER: '',
                      CENTRO_ID: '',
                      QUIZ_ID: ''
                    }
                  }
                  placeholder="Não respondido"
                  question={questionAnswered.question}
                  questionIndex={index}
                  onAnswerChange={handleAnswerChange}
                />
              </div>
            ))
          )}
        </div>

          </>
        )}

        {answersLoaded && <p className="mt-2 text-sm">Perguntas Faltantes: {perguntasFaltantes.length}</p>}

        {answersLoaded && (
          <div className="mt-2 p-3 bg-white/70 rounded-lg shadow-inner border border-gray-200">
            <h3 className="text-base font-semibold mb-2 text-gray-800">Pendências</h3>
            {notMetCriterias.length === 0 ? (
              <div className="flex items-center text-green-600 font-medium">
                <FiCheckCircle className="mr-2" />
                Sem pendências! Tudo está completo.
              </div>
            ) : (
              <ul className="list-none space-y-2">
                {notMetCriterias.map((criteria, index) => (
                  <li key={index} className="flex items-center bg-red-100 p-2 rounded-md shadow-sm text-red-700">
                    <FiAlertTriangle className="mr-2" />
                    <span className="font-medium">{criteria}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>

      <div className="mt-3">
        <AcoesCoordenadorCentro
          centroId={centro._id}
          centro={centro}
          coordQuestionsAnswered={questoesCoordenador}
          onVerRespostas={handleCardClick}
          onVerHistorico={handleHistoryClick}
          onFinalizarAnalise={(status: boolean) => {
            setFinalizou(status)
          }
          }
          hasSummary={normalizedSummaries.length > 0}
          summaries={normalizedSummaries}
          detailsLoaded={answersLoaded}
        />
      </div>
    </Card>
  );
};

export default House_Card;
