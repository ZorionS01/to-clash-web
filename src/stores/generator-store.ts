"use client"

import { create } from "zustand"

import {
  createDefaultForm,
  type GeneratedConfig,
  type GeneratorForm,
} from "@/lib/clash-config"

interface GeneratorState {
  form: GeneratorForm
  result: GeneratedConfig | null
  message: string | null
  apiStatus: string | null
  isBusy: boolean
  setField: <K extends keyof GeneratorForm>(
    field: K,
    value: GeneratorForm[K]
  ) => void
  setResult: (result: GeneratedConfig | null) => void
  reset: () => void
  setMessage: (message: string | null) => void
  setApiStatus: (apiStatus: string | null) => void
  setBusy: (isBusy: boolean) => void
}

export const useGeneratorStore = create<GeneratorState>((set) => ({
  form: createDefaultForm(),
  result: null,
  message: null,
  apiStatus: null,
  isBusy: false,
  setField: (field, value) =>
    set((state) => ({
      form: {
        ...state.form,
        [field]: value,
      },
      message: null,
    })),
  setResult: (result) => set({ result }),
  reset: () =>
    set({
      form: createDefaultForm(),
      result: null,
      message: null,
      isBusy: false,
    }),
  setMessage: (message) => set({ message }),
  setApiStatus: (apiStatus) => set({ apiStatus }),
  setBusy: (isBusy) => set({ isBusy }),
}))
