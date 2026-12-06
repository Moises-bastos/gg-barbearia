import "./style.css";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../../lib/supabase";
import { sucesso, erro, aviso } from "../../../utils/toast";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { ptBR } from "date-fns/locale";
import { format, parseISO } from "date-fns";

type BloqueioHorario = {
  id: number;
  data: string;
  motivo: string;
  hora_inicio: string | null;
  hora_fim: string | null;
};

type AgendamentoExistente = {
  horario: string;
  servico: string;
  duracao: number | null;
};

type HorarioFuncionamento = {
  dia_semana: number;
  aberto: boolean;
  hora_inicio: string | null;
  hora_fim: string | null;
  intervalo_ativo: boolean;
  intervalo_inicio: string | null;
  intervalo_fim: string | null;
};

function Agendamento() {
  const location = useLocation();
  const servico = location.state;

  const dataHoje = format(new Date(), "yyyy-MM-dd");

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [lembrarDados, setLembrarDados] = useState(false);
  const [dataSelecionada, setDataSelecionada] = useState(dataHoje);
  const [horarioSelecionado, setHorarioSelecionado] = useState("");
  const [agendamentoConfirmado, setAgendamentoConfirmado] = useState(false);

  const [agendamentosExistentes, setAgendamentosExistentes] = useState<
    AgendamentoExistente[]
  >([]);

  const [bloqueios, setBloqueios] = useState<BloqueioHorario[]>([]);

  const [horarioFuncionamento, setHorarioFuncionamento] =
    useState<HorarioFuncionamento | null>(null);

  const [carregandoHorario, setCarregandoHorario] = useState(true);
  const [dataBloqueada, setDataBloqueada] = useState(false);
  const [linkCancelamento, setLinkCancelamento] = useState("");

  useEffect(() => {
    buscarAgendamentos();
    buscarBloqueios();
  }, [dataSelecionada]);

  useEffect(() => {
    let ativo = true;

    async function buscarHorarioFuncionamento() {
      setCarregandoHorario(true);

      const diaSemana = parseISO(dataSelecionada).getDay();

      const { data, error } = await supabase
        .from("horarios_funcionamento")
        .select("*")
        .eq("dia_semana", diaSemana)
        .maybeSingle();

      if (!ativo) return;

      if (error) {
        console.error("Erro ao buscar horário de funcionamento:", error);
        setHorarioFuncionamento(null);
      } else {
        setHorarioFuncionamento(data as HorarioFuncionamento | null);
      }

      setCarregandoHorario(false);
      setHorarioSelecionado("");
    }

    buscarHorarioFuncionamento();

    return () => {
      ativo = false;
    };
  }, [dataSelecionada]);

  useEffect(() => {
    const dadosSalvos = localStorage.getItem("gg_cliente");

    if (!dadosSalvos) return;

    try {
      const cliente = JSON.parse(dadosSalvos);

      setNome(cliente.nome || "");
      setTelefone(cliente.telefone || "");
      setLembrarDados(true);
    } catch (error) {
      console.log("Erro ao carregar dados salvos:", error);

      localStorage.removeItem("gg_cliente");
    }
  }, []);

  if (!servico) {
    return <h1>Nenhum serviço selecionado.</h1>;
  }

  function horarioParaMinutos(horario: string) {
    const [hora, minuto] = horario.split(":").map(Number);

    return hora * 60 + minuto;
  }

  function obterDuracaoServico(): number {
    const duracaoTexto = servico?.duracao;

    if (!duracaoTexto) {
      return 30;
    }

    const numero = Number(String(duracaoTexto).replace(/\D/g, ""));

    return numero > 0 ? numero : 30;
  }

  async function buscarAgendamentos() {
    const { data, error } = await supabase
      .from("agendamentos")
      .select("horario, servico, duracao")
      .eq("data", dataSelecionada)
      .neq("status", "Cancelado");

    if (error) {
      console.log(error);

      setAgendamentosExistentes([]);

      return;
    }

    setAgendamentosExistentes((data as AgendamentoExistente[]) || []);
  }

  async function buscarBloqueios() {
    const { data, error } = await supabase
      .from("dias_bloqueados")
      .select("id, data, motivo, hora_inicio, hora_fim")
      .eq("data", dataSelecionada);

    if (error) {
      console.log("Erro ao buscar bloqueios:", error);

      setBloqueios([]);
      setDataBloqueada(false);

      return;
    }

    const bloqueiosEncontrados = (data as BloqueioHorario[]) || [];

    setBloqueios(bloqueiosEncontrados);

    const bloqueioDiaInteiro = bloqueiosEncontrados.some(
      (bloqueio) => bloqueio.hora_inicio === null && bloqueio.hora_fim === null,
    );

    setDataBloqueada(bloqueioDiaInteiro);

    setHorarioSelecionado("");
  }

  function intervaloBloqueado(inicio: number, fim: number) {
    if (dataBloqueada) {
      return true;
    }

    return bloqueios.some((bloqueio) => {
      if (bloqueio.hora_inicio === null && bloqueio.hora_fim === null) {
        return true;
      }

      if (!bloqueio.hora_inicio || !bloqueio.hora_fim) {
        return false;
      }

      const inicioBloqueio = horarioParaMinutos(
        bloqueio.hora_inicio.slice(0, 5),
      );

      const fimBloqueio = horarioParaMinutos(bloqueio.hora_fim.slice(0, 5));

      return inicio < fimBloqueio && fim > inicioBloqueio;
    });
  }

  function intervaloOcupado(inicio: number, fim: number) {
    return agendamentosExistentes.some((agendamento) => {
      const inicioExistente = horarioParaMinutos(agendamento.horario);

      const duracaoExistente = agendamento.duracao || 30;

      const fimExistente = inicioExistente + duracaoExistente;

      return inicio < fimExistente && fim > inicioExistente;
    });
  }

  const agora = new Date();

  const horarioAtual = agora.getHours() * 60 + agora.getMinutes();

  const diaSemana = parseISO(dataSelecionada).getDay();

  const diaFechado = !horarioFuncionamento || !horarioFuncionamento.aberto;

  const inicioFuncionamento = horarioFuncionamento?.hora_inicio
    ? horarioParaMinutos(horarioFuncionamento.hora_inicio.slice(0, 5))
    : 0;

  const fimFuncionamento = horarioFuncionamento?.hora_fim
    ? horarioParaMinutos(horarioFuncionamento.hora_fim.slice(0, 5))
    : 0;

  const inicioAlmoco =
    horarioFuncionamento?.intervalo_ativo &&
    horarioFuncionamento.intervalo_inicio
      ? horarioParaMinutos(horarioFuncionamento.intervalo_inicio.slice(0, 5))
      : null;

  const fimAlmoco =
    horarioFuncionamento?.intervalo_ativo && horarioFuncionamento.intervalo_fim
      ? horarioParaMinutos(horarioFuncionamento.intervalo_fim.slice(0, 5))
      : null;

  const duracaoServico = obterDuracaoServico();

  function intervaloPassaPeloAlmoco(inicio: number, fim: number) {
    if (inicioAlmoco === null || fimAlmoco === null) {
      return false;
    }

    return inicio < fimAlmoco && fim > inicioAlmoco;
  }

  function gerarHorariosFuncionamento(): string[] {
    if (
      !horarioFuncionamento?.aberto ||
      !horarioFuncionamento.hora_inicio ||
      !horarioFuncionamento.hora_fim
    ) {
      return [];
    }

    const inicio = horarioParaMinutos(
      horarioFuncionamento.hora_inicio.slice(0, 5),
    );

    const fim = horarioParaMinutos(horarioFuncionamento.hora_fim.slice(0, 5));

    const resultado: string[] = [];

    for (let minuto = inicio; minuto < fim; minuto += 5) {
      const hora = String(Math.floor(minuto / 60)).padStart(2, "0");
      const minutos = String(minuto % 60).padStart(2, "0");

      resultado.push(`${hora}:${minutos}`);
    }

    return resultado;
  }

  const horariosDisponiveis = gerarHorariosFuncionamento().filter((horario) => {
    const inicio = horarioParaMinutos(horario);

    const fim = inicio + duracaoServico;

    if (inicio < inicioFuncionamento) {
      return false;
    }

    if (fim > fimFuncionamento) {
      return false;
    }

    if (intervaloPassaPeloAlmoco(inicio, fim)) {
      return false;
    }

    if (intervaloBloqueado(inicio, fim)) {
      return false;
    }

    if (intervaloOcupado(inicio, fim)) {
      return false;
    }

    if (dataSelecionada === dataHoje) {
      if (inicio <= horarioAtual) {
        return false;
      }
    }

    return true;
  });

  function formatarTelefone(valor: string) {
    const numeros = valor.replace(/\D/g, "");

    if (numeros.length <= 2) {
      return numeros;
    }

    if (numeros.length <= 7) {
      return `(${numeros.slice(0, 2)}) ${numeros.slice(2)}`;
    }

    return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 7)}-${numeros.slice(
      7,
      11,
    )}`;
  }

  function validarNome(nome: string) {
    const nomeLimpo = nome.trim();

    if (nomeLimpo.length < 3) {
      return "Digite um nome com pelo menos 3 letras.";
    }

    if (nomeLimpo.length > 60) {
      return "Nome muito grande.";
    }

    const regex = /^[A-Za-zÀ-ÿ\s]+$/;

    if (!regex.test(nomeLimpo)) {
      return "O nome deve conter apenas letras.";
    }

    return null;
  }

  async function confirmarAgendamento() {
    if (dataBloqueada) {
      aviso("Esta data está bloqueada pelo barbeiro.");

      return;
    }

    if (carregandoHorario) {
      aviso("Aguarde o carregamento dos horários.");

      return;
    }

    if (diaFechado) {
      aviso("A GG Barbearia não funciona neste dia.");

      return;
    }

    const erroNome = validarNome(nome);

    if (erroNome) {
      aviso(erroNome);

      return;
    }

    const telefoneLimpo = telefone.replace(/\D/g, "");

    if (telefoneLimpo.length !== 11) {
      aviso("Digite um telefone válido.");

      return;
    }

    if (!horarioSelecionado) {
      aviso("Escolha um horário.");

      return;
    }

    const { data: horarioAtualizado, error: erroHorario } = await supabase
      .from("horarios_funcionamento")
      .select("*")
      .eq("dia_semana", diaSemana)
      .maybeSingle();

    if (erroHorario || !horarioAtualizado || !horarioAtualizado.aberto) {
      aviso(
        "A barbearia não está atendendo neste dia ou não foi possível verificar os horários.",
      );

      setHorarioSelecionado("");

      return;
    }

    const inicioConfigurado = horarioAtualizado.hora_inicio
      ? horarioParaMinutos(horarioAtualizado.hora_inicio.slice(0, 5))
      : 0;

    const fimConfigurado = horarioAtualizado.hora_fim
      ? horarioParaMinutos(horarioAtualizado.hora_fim.slice(0, 5))
      : 0;

    const inicioAlmocoConfigurado =
      horarioAtualizado.intervalo_ativo && horarioAtualizado.intervalo_inicio
        ? horarioParaMinutos(horarioAtualizado.intervalo_inicio.slice(0, 5))
        : null;

    const fimAlmocoConfigurado =
      horarioAtualizado.intervalo_ativo && horarioAtualizado.intervalo_fim
        ? horarioParaMinutos(horarioAtualizado.intervalo_fim.slice(0, 5))
        : null;

    const inicioSelecionado = horarioParaMinutos(horarioSelecionado);

    const fimSelecionado = inicioSelecionado + duracaoServico;

    if (
      inicioSelecionado < inicioConfigurado ||
      fimSelecionado > fimConfigurado
    ) {
      aviso("Esse serviço não cabe no horário de funcionamento.");

      setHorarioSelecionado("");

      return;
    }

    if (
      inicioAlmocoConfigurado !== null &&
      fimAlmocoConfigurado !== null &&
      inicioSelecionado < fimAlmocoConfigurado &&
      fimSelecionado > inicioAlmocoConfigurado
    ) {
      aviso("Esse serviço passa pelo horário de almoço.");

      setHorarioSelecionado("");

      return;
    }

    const { data: bloqueiosAtualizados } = await supabase
      .from("dias_bloqueados")
      .select("id, data, motivo, hora_inicio, hora_fim")
      .eq("data", dataSelecionada);

    const bloqueiosAtuais = (bloqueiosAtualizados as BloqueioHorario[]) || [];

    const diaInteiroAtual = bloqueiosAtuais.some(
      (bloqueio) => bloqueio.hora_inicio === null && bloqueio.hora_fim === null,
    );

    if (diaInteiroAtual) {
      aviso("O barbeiro bloqueou esta data.");

      setDataBloqueada(true);

      setBloqueios(bloqueiosAtuais);

      setHorarioSelecionado("");

      return;
    }

    const bloqueioNoIntervalo = bloqueiosAtuais.some((bloqueio) => {
      if (bloqueio.hora_inicio === null && bloqueio.hora_fim === null) {
        return true;
      }

      if (!bloqueio.hora_inicio || !bloqueio.hora_fim) {
        return false;
      }

      const inicioBloqueio = horarioParaMinutos(
        bloqueio.hora_inicio.slice(0, 5),
      );

      const fimBloqueio = horarioParaMinutos(bloqueio.hora_fim.slice(0, 5));

      return inicioSelecionado < fimBloqueio && fimSelecionado > inicioBloqueio;
    });

    if (bloqueioNoIntervalo) {
      aviso("Esse horário foi bloqueado pelo barbeiro.");

      setBloqueios(bloqueiosAtuais);

      setHorarioSelecionado("");

      return;
    }

    const { data: agendamentosAtualizados } = await supabase
      .from("agendamentos")
      .select("id, horario, servico, duracao")
      .eq("data", dataSelecionada)
      .neq("status", "Cancelado");

    const conflitos = (agendamentosAtualizados || []).some(
      (agendamento: {
        horario: string;
        servico: string;
        duracao: number | null;
      }) => {
        const inicioExistente = horarioParaMinutos(agendamento.horario);

        const duracaoExistente = agendamento.duracao || 30;

        const fimExistente = inicioExistente + duracaoExistente;

        return (
          inicioSelecionado < fimExistente && fimSelecionado > inicioExistente
        );
      },
    );

    if (conflitos) {
      erro("Esse horário ficou indisponível.");

      await buscarAgendamentos();

      setHorarioSelecionado("");

      return;
    }

    const { data: novoAgendamento, error: insertError } = await supabase
      .from("agendamentos")
      .insert([
        {
          nome: nome.trim(),
          telefone: telefoneLimpo,
          servico: servico.nome,
          preco: Number(servico.preco.replace("R$", "").replace(",", ".")),
          duracao: duracaoServico,
          horario: horarioSelecionado,
          data: dataSelecionada,
          status: "Pendente",
        },
      ])
      .select("id")
      .single();

    if (insertError) {
      console.log(insertError);

      erro("Erro ao salvar agendamento.");

      return;
    }

    if (!novoAgendamento) {
      erro("Não foi possível identificar o agendamento.");

      return;
    }

    const link = `${window.location.origin}/cancelar-agendamento?id=${novoAgendamento.id}`;

    setLinkCancelamento(link);

    if (lembrarDados) {
      localStorage.setItem(
        "gg_cliente",
        JSON.stringify({
          nome: nome.trim(),
          telefone: telefone,
        }),
      );
    } else {
      localStorage.removeItem("gg_cliente");
    }

    sucesso("Agendamento realizado com sucesso!");

    setAgendamentoConfirmado(true);

    setNome("");
    setTelefone("");

    await buscarAgendamentos();
  }

  function novoAgendamento() {
    setAgendamentoConfirmado(false);

    setLinkCancelamento("");

    setDataSelecionada(dataHoje);

    setHorarioSelecionado("");
  }

  return (
    <div className="agendamento">
      <div className="agendamento-card">
        {!agendamentoConfirmado ? (
          <>
            <h1>Agendamento</h1>

            <div className="info-servico">
              <h2>{servico.nome}</h2>

              <p>Preço: {servico.preco}</p>

              <p>Duração: {servico.duracao}</p>
            </div>

            <div className="input-group">
              <label>Nome</label>

              <input
                type="text"
                placeholder="Digite seu nome"
                value={nome}
                maxLength={60}
                onChange={(e) => {
                  const valor = e.target.value.replace(/\s{2,}/g, " ");

                  setNome(valor);
                }}
              />
            </div>

            <div className="input-group">
              <label>Telefone</label>

              <input
                type="tel"
                placeholder="(99) 99999-9999"
                value={telefone}
                maxLength={15}
                onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
              />
            </div>

            <label className="lembrar-dados">
              <input
                type="checkbox"
                checked={lembrarDados}
                onChange={(e) => setLembrarDados(e.target.checked)}
              />

              <span>Lembrar meus dados neste aparelho</span>
            </label>

            <div className="input-group">
              <label>Data</label>

              <DatePicker
                selected={parseISO(dataSelecionada)}
                onChange={(date: Date | null) => {
                  if (!date) {
                    return;
                  }

                  const data = format(date, "yyyy-MM-dd");

                  setDataSelecionada(data);

                  setHorarioSelecionado("");
                }}
                minDate={new Date()}
                locale={ptBR}
                dateFormat="dd/MM/yyyy"
                placeholderText={"Selecione uma data"}
              />
            </div>

            <h3>Escolha um horário</h3>

            {carregandoHorario ? (
              <p className="sem-horarios">
                Carregando horários de funcionamento...
              </p>
            ) : diaFechado ? (
              <p className="sem-horarios">
                A GG Barbearia não funciona neste dia.
              </p>
            ) : dataBloqueada ? (
              <p className="sem-horarios">
                O barbeiro não atenderá nesta data.
              </p>
            ) : horariosDisponiveis.length === 0 ? (
              <p className="sem-horarios">
                Não há horários disponíveis para este serviço nesta data.
              </p>
            ) : (
              <div className="horarios">
                {horariosDisponiveis.map((horario) => (
                  <button
                    key={horario}
                    type="button"
                    className={
                      horarioSelecionado === horario
                        ? "horario ativo"
                        : "horario"
                    }
                    onClick={() => setHorarioSelecionado(horario)}
                  >
                    {horario}
                  </button>
                ))}
              </div>
            )}

            <button
              className="botao-confirmar"
              onClick={confirmarAgendamento}
              disabled={
                carregandoHorario ||
                diaFechado ||
                dataBloqueada ||
                !horarioSelecionado
              }
            >
              Confirmar Agendamento
            </button>
          </>
        ) : (
          <div className="sucesso-agendamento">
            <div className="check-animado">
              <div className="check-circulo">
                <span>✓</span>
              </div>
            </div>

            <h1>Agendamento confirmado!</h1>

            <p className="sucesso-subtitulo">
              Seu horário foi reservado com sucesso.
            </p>

            <div className="resumo-agendamento">
              <div className="resumo-item">
                <span>💈 Serviço</span>

                <strong>{servico.nome}</strong>
              </div>

              <div className="resumo-item">
                <span>📅 Data</span>

                <strong>{dataSelecionada}</strong>
              </div>

              <div className="resumo-item">
                <span>🕐 Horário</span>

                <strong>{horarioSelecionado}</strong>
              </div>
            </div>

            {linkCancelamento && (
              <div className="cancelamento-sucesso">
                <p>Precisou desistir do corte?</p>

                <a
                  href={linkCancelamento}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Cancelar agendamento
                </a>
              </div>
            )}

            <button
              type="button"
              className="botao-novo-agendamento"
              onClick={novoAgendamento}
            >
              Fazer outro agendamento
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Agendamento;
