// @vitest-environment jsdom
import React, { createElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  GammaRecordDrawer,
  type GammaEditor,
} from "../client/src/components/gamma/GammaRegister";
import type {
  GammaApplicationField,
  GammaSection,
} from "../shared/gamma-workbook";
const pair = (pt: string, en = pt) => ({ pt, en });
afterEach(cleanup);
const noOp = () => {};
function renderDrawer(
  section: GammaSection,
  props: Record<string, unknown> = {}
) {
  const onChange = vi.fn();
  const editor: GammaEditor = {
    section,
    row: {
      id: "synthetic-not-persisted",
      values: { text: "User writes Education freely" },
    },
    values: { text: "User writes Education freely" },
    revision: 2,
    dirty: false,
    isNew: true,
  };
  function Harness() {
    const [state, setState] = useState(editor);
    return createElement(GammaRecordDrawer, {
      editor: state,
      language: "pt",
      canEdit: true,
      canConfigure: true,
      pending: false,
      error: null,
      onChange: (key, value) => {
        onChange(key, value);
        setState(current => ({
          ...current,
          dirty: true,
          values: { ...current.values, [key]: value },
        }));
      },
      onClose: noOp,
      onSave: noOp,
      onRefresh: noOp,
      ...props,
    });
  }
  render(createElement(Harness));
  return onChange;
}
describe("Gamma workbook form usability", () => {
  it("shows bilingual guidance and chapter A–E options, without translating user input or hiding typed fields", () => {
    const fields: GammaApplicationField[] = [
      {
        key: "text",
        section: "A",
        label: pair("Projeto", "Project"),
        type: "text",
        sourceCell: "B9",
      },
      {
        key: "answer",
        section: "B",
        label: pair("Resumo", "Summary"),
        type: "longtext",
        sourceCell: "B31",
        guidance: pair(
          "Explique em até 150 palavras.",
          "Explain in up to 150 words."
        ),
      },
      ...(["C", "D", "E"] as const).map(section => ({
        key: section,
        section,
        label: pair(`Secção ${section}`, `Section ${section}`),
        type: "text" as const,
        sourceCell: `B${section}`,
      })),
    ];
    const section: GammaSection = {
      id: "application",
      title: pair("Candidatura", "Application"),
      rows: [],
      columns: fields.map(field => ({
        key: field.key,
        label: field.label,
        type: field.type,
        editable: true,
      })),
    };
    renderDrawer(section, { applicationFields: fields });
    const select = screen.getByLabelText("Capítulo") as HTMLSelectElement;
    expect(select.options).toHaveLength(6);
    expect((screen.getByLabelText("Projeto") as HTMLInputElement).value).toBe(
      "User writes Education freely"
    );
    fireEvent.change(select, { target: { value: "B" } });
    expect(screen.queryByLabelText("Projeto")).toBeNull();
    expect(screen.getByText("Explique em até 150 palavras.")).toBeTruthy();
    expect(
      screen.getByLabelText("Resumo").getAttribute("aria-describedby")
    ).toBe("gamma-field-answer-guidance");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Com campos sem valor" })
    );
    fireEvent.change(screen.getByLabelText("Resumo"), {
      target: { value: "Education is my free-text answer" },
    });
    expect((screen.getByLabelText("Resumo") as HTMLTextAreaElement).value).toBe(
      "Education is my free-text answer"
    );
  });
  it("sends numeric risk choices as numbers while retaining canonical status values", () => {
    const section: GammaSection = {
      id: "risks",
      title: pair("Riscos", "Risks"),
      rows: [],
      columns: [
        {
          key: "C",
          label: pair("Probabilidade", "Probability"),
          type: "number",
          editable: true,
          options: ["1", "2", "3", "4", "5"],
        },
        {
          key: "status",
          label: pair("Estado", "Status"),
          type: "status",
          editable: true,
          options: ["In progress", "Closed"],
        },
      ],
    };
    const change = renderDrawer(section);
    fireEvent.change(screen.getByLabelText("Probabilidade"), {
      target: { value: "3" },
    });
    expect(change).toHaveBeenCalledWith("C", 3);
    const status = screen.getByLabelText("Estado");
    expect(within(status).getByText("Em curso")).toBeTruthy();
    fireEvent.change(status, { target: { value: "In progress" } });
    expect(change).toHaveBeenCalledWith("status", "In progress");
  });
  it("restores criterion question and weight beside the assessment input", () => {
    const section: GammaSection = {
      id: "assessment",
      title: pair("Avaliação", "Assessment"),
      rows: [],
      columns: [
        {
          key: "C1",
          label: pair("Necessidade local", "Local need"),
          type: "number",
          editable: true,
        },
      ],
    };
    const reference: GammaSection = {
      id: "assessment-criteria",
      title: pair("Critérios", "Criteria"),
      columns: [
        {
          key: "C",
          label: pair("Pergunta", "Question"),
          type: "longtext",
          editable: false,
        },
      ],
      rows: [
        {
          id: "reference",
          values: { A: "C1", C: "Is the need evidenced?", D: 0.12 },
          displayLabels: {
            C: pair(
              "A necessidade está demonstrada?",
              "Is the need evidenced?"
            ),
          },
        },
      ],
    };
    renderDrawer(section, { assessmentReferences: [reference] });
    expect(screen.getByText("A necessidade está demonstrada?")).toBeTruthy();
    expect(screen.getByText(/Peso: 12/)).toBeTruthy();
    expect(
      screen
        .getByLabelText("Necessidade local")
        .getAttribute("aria-describedby")
    ).toBe("gamma-field-C1-guidance");
  });
});
