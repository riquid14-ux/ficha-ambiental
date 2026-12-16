import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OperationPage } from "@shared/page-studio";
import {
  OperationStudioNavigation,
  OperationStudioPagesEditor,
  useOperationPagesDraft,
} from "./OperationStudioNavigation";

type Envelope = { pages: OperationPage[]; revision: number };
const mock = vi.hoisted(() => ({
  role: "admin",
  language: "pt" as "pt" | "en",
  loading: false,
  mustChangePassword: false,
  projectLoading: false,
  project: { id: 7, code: "SIN01", enabledModules: '["operacao"]' },
  query: vi.fn(),
  refetch: vi.fn(),
  mutate: vi.fn(),
  setData: vi.fn(),
  invalidate: vi.fn(),
  data: { pages: [], revision: 4 } as Envelope,
  queryError: null as Error | null,
  fetched: true,
  pending: false,
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: 1,
      role: mock.role,
      mustChangePassword: mock.mustChangePassword,
    },
    loading: mock.loading,
  }),
}));
vi.mock("@/contexts/ProjectContext", () => ({
  useProject: () => ({
    activeProject: mock.project,
    loading: mock.projectLoading,
  }),
}));
vi.mock("@/contexts/LanguageContext", () => ({
  useLanguage: () => ({ language: mock.language }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    pageStudio: {
      listOperationPages: {
        useQuery: (...args: unknown[]) => {
          mock.query(...args);
          return {
            data: mock.data,
            isFetchedAfterMount: mock.fetched,
            error: mock.queryError,
            refetch: mock.refetch,
          };
        },
      },
      saveOperationPages: {
        useMutation: () => ({
          mutateAsync: mock.mutate,
          isPending: mock.pending,
        }),
      },
    },
    useUtils: () => ({
      pageStudio: {
        listOperationPages: {
          setData: mock.setData,
          invalidate: mock.invalidate,
        },
      },
    }),
  },
}));

function page(slug = "energia", enabled = false): OperationPage {
  return {
    slug,
    title: { pt: "Energia", en: "Energy" },
    enabled,
  };
}
function Harness() {
  const state = useOperationPagesDraft();
  const [visible, setVisible] = useState(true);
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "button",
      { onClick: () => setVisible(!visible) },
      "Trocar separador"
    ),
    React.createElement(
      "pre",
      { "data-testid": "draft-state" },
      JSON.stringify({
        dirty: state.dirty,
        saved: state.saved,
        revision: state.revision,
      })
    ),
    visible &&
      React.createElement(OperationStudioPagesEditor, {
        projectId: 7,
        language: mock.language,
        state,
      })
  );
}
const harness = () => React.createElement(Harness);
const input = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement;
const status = () => screen.getByRole("status").textContent;
const state = () =>
  JSON.parse(screen.getByTestId("draft-state").textContent || "{}");
const add = () =>
  fireEvent.click(screen.getByRole("button", { name: "Adicionar aba" }));
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Guardar navegação" }));
const changeTitle = (value: string) =>
  fireEvent.change(input("Título PT"), { target: { value } });

beforeEach(() => {
  mock.role = "admin";
  mock.language = "pt";
  mock.loading = false;
  mock.mustChangePassword = false;
  mock.projectLoading = false;
  mock.project = { id: 7, code: "SIN01", enabledModules: '["operacao"]' };
  mock.data = { pages: [], revision: 4 };
  mock.queryError = null;
  mock.fetched = true;
  mock.pending = false;
  mock.query.mockClear();
  mock.refetch.mockReset();
  mock.mutate.mockReset();
  mock.setData.mockReset();
  mock.invalidate.mockReset().mockResolvedValue(undefined);
  mock.mutate.mockImplementation(async ({ pages, expectedRevision }) => ({
    pages,
    revision: expectedRevision + 1,
  }));
  mock.setData.mockImplementation((_input, result) => {
    mock.data = result;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("OperationStudioPagesEditor rendered navigation workflow", () => {
  it("explains the empty state and exposes a single, clearly scoped save action", () => {
    render(harness());
    expect(screen.getByText("Ainda não há abas adicionais.")).toBeTruthy();
    expect(
      screen.getByText(
        "Guardar abas → abrir página → adicionar conteúdo → ativar quando pronta"
      )
    ).toBeTruthy();
    expect(
      screen.getByText("0 de 20 abas · 0 ativas · 0 inativas")
    ).toBeTruthy();
    expect(status()).toContain("Navegação sem alterações locais");
    expect(screen.getAllByRole("button", { name: /Guardar/ })).toHaveLength(1);
    expect(
      (
        screen.getByRole("button", {
          name: "Guardar navegação",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(state()).toEqual({ dirty: false, saved: false, revision: 4 });
  });

  it("starts disabled and generates a bounded ASCII slug from the PT title until a manual edit", () => {
    render(harness());
    add();
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe(
      "false"
    );
    expect(screen.getByText("Nova · por guardar · Inativa")).toBeTruthy();
    expect(
      screen.getByText("1 de 20 abas · 0 ativas · 1 inativas")
    ).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(state().dirty).toBe(true);
    expect(status()).toContain("Alterações da navegação por guardar");
    const fields = screen.getAllByRole("textbox", { hidden: true });
    expect(fields.map(field => field.getAttribute("aria-label"))).toEqual([
      "Título PT",
      "Title EN",
      "Endereço (slug)",
    ]);
    changeTitle("  ÁGUA, ação & ENERGIA!  ");
    expect(input("Endereço (slug)").value).toBe("agua-acao-energia");
    fireEvent.change(input("Title EN"), {
      target: { value: "Different title" },
    });
    expect(input("Endereço (slug)").value).toBe("agua-acao-energia");
    changeTitle("a".repeat(59) + " eólico");
    expect(input("Endereço (slug)").value).toBe("a".repeat(59));
    changeTitle("Painel de emissões");
    expect(input("Endereço (slug)").value).toBe("painel-de-emissoes");
    fireEvent.change(input("Endereço (slug)"), {
      target: { value: "minha-aba" },
    });
    changeTitle("Novo título PT");
    expect(input("Endereço (slug)").value).toBe("minha-aba");
  });

  it("preserves the draft, dirty and a manually edited slug through tab unmounts and cache refreshes", () => {
    render(harness());
    add();
    changeTitle("Primeiro título");
    fireEvent.change(input("Endereço (slug)"), {
      target: { value: "endereco-fixo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Trocar separador" }));
    expect(screen.queryByLabelText("Título PT")).toBeNull();
    mock.data = { pages: [page("remoto")], revision: 99 };
    fireEvent.click(screen.getByRole("button", { name: "Trocar separador" }));
    expect(input("Título PT").value).toBe("Primeiro título");
    expect(state()).toEqual({ dirty: true, saved: false, revision: 4 });
    changeTitle("Título após voltar");
    expect(input("Endereço (slug)").value).toBe("endereco-fixo");
    expect(input("Endereço (slug)").readOnly).toBe(false);
  });

  it("keeps automatic slug generation after a tab remount if it was never manually edited", () => {
    render(harness());
    add();
    changeTitle("Água");
    fireEvent.click(screen.getByRole("button", { name: "Trocar separador" }));
    fireEvent.click(screen.getByRole("button", { name: "Trocar separador" }));
    changeTitle("Água e energia");
    expect(input("Endereço (slug)").value).toBe("agua-e-energia");
  });

  it("keeps persisted slugs immutable and opens the saved page, not a draft preview", async () => {
    mock.data.pages = [page()];
    render(harness());
    fireEvent.click(screen.getByText("Opções avançadas · endereço"));
    const slug = input("Endereço (slug)");
    expect(slug.readOnly).toBe(true);
    await userEvent.type(slug, "-nao-alterar");
    expect(slug.value).toBe("energia");
    fireEvent.change(slug, { target: { value: "nao-alterar" } });
    expect(slug.value).toBe("energia");
    changeTitle("Título mais claro");
    expect(slug.value).toBe("energia");
    expect(
      screen.getByText(/Endereço permanente: não pode ser alterado/)
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Abrir página guardada" })
        .getAttribute("href")
    ).toBe("/operacao/p/energia");
    expect(
      screen.getByText(/Não é uma pré-visualização deste rascunho/)
    ).toBeTruthy();
    save();
    await waitFor(() => expect(state().saved).toBe(true));
    expect(mock.mutate.mock.calls[0][0].pages[0]).toEqual({
      ...page(),
      title: { pt: "Título mais claro", en: "Energy" },
    });
  });

  it("saves with CAS, updates and invalidates the scoped cache, clears dirty and locks the new address", async () => {
    render(harness());
    add();
    changeTitle("Energia renovável");
    fireEvent.change(input("Title EN"), {
      target: { value: "Renewable energy" },
    });
    save();
    await waitFor(() => expect(state().saved).toBe(true));
    const pages = [
      {
        slug: "energia-renovavel",
        title: { pt: "Energia renovável", en: "Renewable energy" },
        enabled: false,
      },
    ];
    expect(mock.mutate).toHaveBeenCalledTimes(1);
    expect(mock.mutate).toHaveBeenCalledWith({
      projectId: 7,
      expectedRevision: 4,
      pages,
    });
    expect(mock.setData).toHaveBeenCalledTimes(1);
    expect(mock.setData).toHaveBeenCalledWith(
      { projectId: 7 },
      { pages, revision: 5 }
    );
    expect(mock.invalidate).toHaveBeenCalledTimes(1);
    expect(mock.invalidate).toHaveBeenCalledWith({ projectId: 7 });
    expect(state()).toEqual({ dirty: false, saved: true, revision: 5 });
    expect(status()).toBe("Navegação guardada. · Revisão 5");
    expect(input("Endereço (slug)").readOnly).toBe(true);
    expect(screen.getByText("Guardada · Inativa")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Abrir página guardada" })
        .getAttribute("href")
    ).toBe("/operacao/p/energia-renovavel");
    changeTitle("Outro título");
    expect(input("Endereço (slug)").value).toBe("energia-renovavel");
    expect(state()).toEqual({ dirty: true, saved: false, revision: 5 });
  });

  it("does not report a committed save as failed if background invalidation rejects", async () => {
    mock.invalidate.mockRejectedValue(new Error("offline"));
    render(harness());
    add();
    changeTitle("Água");
    save();
    await waitFor(() => expect(state().saved).toBe(true));
    expect(state().dirty).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("preserves edits on a CAS conflict and clears dirty only after a confirmed successful reload", async () => {
    mock.data.pages = [page()];
    mock.mutate.mockRejectedValue(
      Object.assign(new Error("Conflito"), {
        data: { code: "CONFLICT" },
      })
    );
    mock.refetch.mockResolvedValue({
      data: {
        pages: [{ ...page(), title: { pt: "Remoto", en: "Remote" } }],
        revision: 8,
      },
      error: null,
    });
    render(harness());
    changeTitle("Meu rascunho");
    save();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "O rascunho foi preservado"
      )
    );
    expect(input("Título PT").value).toBe("Meu rascunho");
    expect(state().dirty).toBe(true);
    expect(mock.mutate.mock.calls[0][0].expectedRevision).toBe(4);
    expect(mock.invalidate).not.toHaveBeenCalled();
    expect(status()).toContain("Conflito de revisão");
    expect(
      (
        screen.getByRole("button", {
          name: "Guardar navegação",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Recarregar lista" }));
    expect(mock.refetch).not.toHaveBeenCalled();
    expect(state().dirty).toBe(true);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Recarregar lista" }));
    await waitFor(() => expect(input("Título PT").value).toBe("Remoto"));
    expect(state()).toEqual({ dirty: false, saved: false, revision: 8 });
    expect(input("Endereço (slug)").readOnly).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("retains dirty and the draft after a non-conflict save failure or a failed reload", async () => {
    mock.data.pages = [page()];
    mock.mutate.mockRejectedValue(new Error("Sem rede"));
    mock.refetch.mockResolvedValue({ error: new Error("Ainda sem rede") });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(harness());
    changeTitle("Preservar");
    save();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Sem rede")
    );
    fireEvent.click(screen.getByRole("button", { name: "Recarregar lista" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Ainda sem rede")
    );
    expect(state()).toEqual({ dirty: true, saved: false, revision: 4 });
    expect(input("Título PT").value).toBe("Preservar");
    expect(mock.setData).not.toHaveBeenCalled();
  });

  it("validates duplicate addresses without sending metadata or calling the server", () => {
    mock.data.pages = [page()];
    render(harness());
    add();
    const next = within(screen.getByRole("region", { name: "Aba 2" }));
    fireEvent.change(next.getByLabelText("Título PT"), {
      target: { value: "Energia" },
    });
    save();
    expect(screen.getByRole("alert").textContent).toContain("endereços únicos");
    expect(mock.mutate).not.toHaveBeenCalled();
    expect(state().dirty).toBe(true);
  });

  it("marks visibility, ordering and removal dirty while preserving permanent identity", async () => {
    mock.data.pages = [
      page("energia"),
      { ...page("agua", true), title: { pt: "Água", en: "Water" } },
    ];
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(harness());
    fireEvent.click(screen.getAllByRole("switch")[0]);
    expect(state().dirty).toBe(true);
    expect(
      screen.getByText("2 de 20 abas · 2 ativas · 0 inativas")
    ).toBeTruthy();
    save();
    await waitFor(() => expect(state().dirty).toBe(false));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Mover aba para cima" })[1]
    );
    expect(state().dirty).toBe(true);
    const first = within(screen.getByRole("region", { name: "Aba 1" }));
    expect(
      (first.getByLabelText("Endereço (slug)") as HTMLInputElement).value
    ).toBe("agua");
    expect(
      (first.getByLabelText("Endereço (slug)") as HTMLInputElement).readOnly
    ).toBe(true);
    save();
    await waitFor(() => expect(state().dirty).toBe(false));
    fireEvent.click(
      screen.getAllByRole("button", { name: "Remover aba da lista" })[0]
    );
    expect(state().dirty).toBe(true);
    expect(
      screen.getByText("1 de 20 abas · 1 ativas · 0 inativas")
    ).toBeTruthy();
    expect(input("Endereço (slug)").value).toBe("energia");
  });

  it("stops additions at 20 pages and shows pending navigation-save state", () => {
    mock.data.pages = Array.from({ length: 20 }, (_, index) =>
      page(`aba-${index}`)
    );
    const view = render(harness());
    expect(
      (
        screen.getByRole("button", {
          name: "Adicionar aba",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      screen.getByText("20 de 20 abas · 0 ativas · 20 inativas")
    ).toBeTruthy();
    mock.pending = true;
    view.rerender(harness());
    expect(
      screen.getByRole("button", { name: "A guardar navegação…" })
    ).toBeTruthy();
    expect(status()).toContain("A guardar navegação…");
    expect(screen.getAllByRole("group")[0].hasAttribute("disabled")).toBe(true);
  });

  it("does not hydrate from cached data before the fresh read, and reports a loading failure clearly", () => {
    mock.fetched = false;
    const view = render(harness());
    expect(screen.getByText("A carregar abas…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Adicionar aba" })).toBeNull();
    mock.fetched = true;
    mock.queryError = new Error("Erro de leitura");
    view.rerender(harness());
    expect(screen.getByRole("alert").textContent).toContain("Erro de leitura");
    expect(screen.queryByText("A carregar abas…")).toBeNull();
    expect(screen.getByText(/Não foi possível carregar as abas/)).toBeTruthy();
  });

  it("renders the same workflow and scoped save labels in English", () => {
    mock.language = "en";
    render(harness());
    expect(screen.getByText("No additional pages yet.")).toBeTruthy();
    expect(
      screen.getByText(
        "Save pages → open page → add content → enable when ready"
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add page" }));
    expect(screen.getByText("New · unsaved · Disabled")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Save navigation" })
    ).toBeTruthy();
    expect(status()).toContain("Unsaved navigation changes");
  });

  it.each([
    [
      "non-admin",
      () => {
        mock.role = "op";
      },
    ],
    [
      "auth loading",
      () => {
        mock.loading = true;
      },
    ],
    [
      "password change",
      () => {
        mock.mustChangePassword = true;
      },
    ],
    [
      "project loading",
      () => {
        mock.projectLoading = true;
      },
    ],
    [
      "wrong project",
      () => {
        mock.project.id = 8;
      },
    ],
    [
      "disabled module",
      () => {
        mock.project.enabledModules = "[]";
      },
    ],
  ])("does not expose or enable editing for %s", (_name, arrange) => {
    arrange();
    render(harness());
    expect(screen.queryByText("Abas de Operação")).toBeNull();
    expect(mock.query.mock.calls.at(-1)?.[1].enabled).toBe(false);
    expect(mock.mutate).not.toHaveBeenCalled();
  });
});

describe("OperationStudioNavigation rendered visibility", () => {
  it("shows admins disabled pages but shows operational users only enabled pages", () => {
    mock.data.pages = [
      page("energia", true),
      { ...page("agua"), title: { pt: "Água", en: "Water" } },
    ];
    const view = render(
      React.createElement(OperationStudioNavigation, { projectId: 7 })
    );
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByText("Inativa")).toBeTruthy();
    mock.role = "op";
    view.rerender(
      React.createElement(OperationStudioNavigation, { projectId: 7 })
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "Energia" }).getAttribute("href")
    ).toBe("/operacao/p/energia");
    expect(screen.queryByText("Água")).toBeNull();
  });

  it("hides stale cached links before a fresh read and on errors", () => {
    mock.data.pages = [page()];
    mock.fetched = false;
    const view = render(
      React.createElement(OperationStudioNavigation, { projectId: 7 })
    );
    expect(screen.queryByRole("navigation")).toBeNull();
    mock.fetched = true;
    mock.queryError = new Error("Sem acesso");
    view.rerender(
      React.createElement(OperationStudioNavigation, { projectId: 7 })
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
