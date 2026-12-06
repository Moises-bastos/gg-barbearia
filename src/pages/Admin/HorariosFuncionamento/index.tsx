import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";
import { sucesso, erro } from "../../../utils/toast";
import "./index.css";
type HorarioFuncionamento = {
  dia_semana: number;
  aberto: boolean;
  hora_inicio: string | null;
  hora_fim: string | null;
  intervalo_ativo: boolean;
  intervalo_inicio: string | null;
  intervalo_fim: string | null;
};

const dias = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const horariosPadrao: HorarioFuncionamento[] = dias.map((_, index) => ({
  dia_semana: index,
  aberto: index !== 0,
  hora_inicio: index === 0 ? null : "08:00",
  hora_fim: index === 0 ? null : "18:30",
  intervalo_ativo: index !== 0,
  intervalo_inicio: index === 0 ? null : "12:00",
  intervalo_fim: index === 0 ? null : index === 6 ? "13:30" : "14:00",
}));

function HorariosFuncionamento() {
  const [horarios, setHorarios] =
    useState<HorarioFuncionamento[]>(horariosPadrao);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    async function carregarHorarios() {
      const { data, error } = await supabase
        .from("horarios_funcionamento")
        .select("*")
        .order("dia_semana");

      if (error) {
        erro("Não foi possível carregar os horários.");
        setCarregando(false);
        return;
      }

      if (data && data.length > 0) {
        setHorarios(
          horariosPadrao.map((padrao) => {
            const encontrado = data.find(
              (item) => item.dia_semana === padrao.dia_semana,
            );

            return encontrado ? { ...padrao, ...encontrado } : padrao;
          }),
        );
      }

      setCarregando(false);
    }

    carregarHorarios();
  }, []);

  function atualizarHorario(
    dia: number,
    campo: keyof HorarioFuncionamento,
    valor: boolean | string | null,
  ) {
    setHorarios((atuais) =>
      atuais.map((horario) =>
        horario.dia_semana === dia ? { ...horario, [campo]: valor } : horario,
      ),
    );
  }

  async function salvarHorarios() {
    for (const horario of horarios) {
      if (!horario.aberto) continue;

      if (!horario.hora_inicio || !horario.hora_fim) {
        erro(
          `Informe os horários de abertura e fechamento de ${dias[horario.dia_semana]}.`,
        );
        return;
      }

      if (horario.hora_inicio >= horario.hora_fim) {
        erro(
          `O fechamento deve ser posterior à abertura em ${dias[horario.dia_semana]}.`,
        );
        return;
      }

      if (horario.intervalo_ativo) {
        if (!horario.intervalo_inicio || !horario.intervalo_fim) {
          erro(`Informe o intervalo de ${dias[horario.dia_semana]}.`);
          return;
        }

        if (
          horario.intervalo_inicio >= horario.intervalo_fim ||
          horario.intervalo_inicio < horario.hora_inicio ||
          horario.intervalo_fim > horario.hora_fim
        ) {
          erro(`O intervalo de ${dias[horario.dia_semana]} está inválido.`);
          return;
        }
      }
    }

    setSalvando(true);

    const dados = horarios.map((horario) => ({
      ...horario,
      updated_at: new Date().toISOString(),
    }));

    const { error: erroSupabase } = await supabase
      .from("horarios_funcionamento")
      .upsert(dados, { onConflict: "dia_semana" });

    setSalvando(false);

    if (erroSupabase) {
      erro("Não foi possível salvar os horários.");
      console.error(erroSupabase);
      return;
    }

    sucesso("Horários de funcionamento atualizados!");
  }

  if (carregando) {
    return <div className="horarios-container">Carregando horários...</div>;
  }

  return (
    <main className="horarios-container">
      <header className="horarios-header">
        <div>
          <h1>Horários de Funcionamento</h1>
          <p>Configure os dias e horários em que a barbearia funciona.</p>
        </div>
      </header>

      <section className="horarios-lista">
        {horarios.map((horario) => (
          <article className="horario-card" key={horario.dia_semana}>
            <div className="horario-dia">
              <h2>{dias[horario.dia_semana]}</h2>

              <label className="horario-toggle">
                <input
                  type="checkbox"
                  checked={horario.aberto}
                  onChange={(e) =>
                    atualizarHorario(
                      horario.dia_semana,
                      "aberto",
                      e.target.checked,
                    )
                  }
                />
                <span>{horario.aberto ? "Aberto" : "Fechado"}</span>
              </label>
            </div>

            {horario.aberto && (
              <>
                <div className="horario-campos">
                  <label>
                    Abertura
                    <input
                      type="time"
                      value={horario.hora_inicio ?? ""}
                      onChange={(e) =>
                        atualizarHorario(
                          horario.dia_semana,
                          "hora_inicio",
                          e.target.value,
                        )
                      }
                    />
                  </label>

                  <label>
                    Fechamento
                    <input
                      type="time"
                      value={horario.hora_fim ?? ""}
                      onChange={(e) =>
                        atualizarHorario(
                          horario.dia_semana,
                          "hora_fim",
                          e.target.value,
                        )
                      }
                    />
                  </label>
                </div>

                <label className="horario-toggle intervalo-toggle">
                  <input
                    type="checkbox"
                    checked={horario.intervalo_ativo}
                    onChange={(e) =>
                      atualizarHorario(
                        horario.dia_semana,
                        "intervalo_ativo",
                        e.target.checked,
                      )
                    }
                  />
                  <span>Possui intervalo para almoço?</span>
                </label>

                {horario.intervalo_ativo && (
                  <div className="horario-campos">
                    <label>
                      Início do intervalo
                      <input
                        type="time"
                        value={horario.intervalo_inicio ?? ""}
                        onChange={(e) =>
                          atualizarHorario(
                            horario.dia_semana,
                            "intervalo_inicio",
                            e.target.value,
                          )
                        }
                      />
                    </label>

                    <label>
                      Fim do intervalo
                      <input
                        type="time"
                        value={horario.intervalo_fim ?? ""}
                        onChange={(e) =>
                          atualizarHorario(
                            horario.dia_semana,
                            "intervalo_fim",
                            e.target.value,
                          )
                        }
                      />
                    </label>
                  </div>
                )}
              </>
            )}
          </article>
        ))}
      </section>

      <button
        className="horarios-salvar"
        onClick={salvarHorarios}
        disabled={salvando}
      >
        {salvando ? "Salvando..." : "Salvar horários"}
      </button>
    </main>
  );
}

export default HorariosFuncionamento;
