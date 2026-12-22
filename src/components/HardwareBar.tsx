"use client";

import { Barcode, Check, Printer, Wifi, X } from "lucide-react";

import { Button, Modal } from "@/components/ui";
import type { useHardware } from "@/lib/hardware";

type Hardware = ReturnType<typeof useHardware>;

export function HardwareToasts({ hardware }: { hardware: Hardware }) {
  if (!hardware.toasts.length) return null;
  return (
    <div className="pointer-events-none fixed right-3 z-[80] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2" style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}>
      {hardware.toasts.map((toast) => {
        const good = toast.tone === "good";
        const Icon = toast.kind === "scanner" ? Barcode : toast.kind === "link" ? Wifi : Printer;
        return (
          <div
            key={toast.id}
            className={`hw-toast pointer-events-auto flex items-center gap-3 rounded-2xl border bg-white px-3 py-3 shadow-xl ${
              good ? "border-emerald-200" : "border-amber-200"
            }`}
            role="status"
          >
            <span
              className={`hw-check relative grid h-11 w-11 shrink-0 place-items-center rounded-full ${
                good ? "bg-emerald-500 text-white" : "bg-amber-400 text-amber-950"
              }`}
            >
              {good ? <Check size={20} strokeWidth={3} /> : <X size={18} strokeWidth={3} />}
              <Icon size={12} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-white p-0.5 text-slate-700" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${good ? "text-emerald-600" : "text-amber-700"}`}>
                {good ? "Connected" : "Disconnected"}
              </p>
              <p className="truncate text-sm font-semibold text-slate-900">
                {toast.kind === "scanner" && good ? "Scanner connected" : toast.kind === "printer" && good ? "Printer connected" : toast.title}
              </p>
              <p className="truncate text-xs text-slate-500">{toast.detail}</p>
            </div>
            <button type="button" className="shrink-0 text-xs font-semibold text-slate-400 hover:text-slate-700" onClick={() => hardware.dismissToast(toast.id)}>
              Close
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function HardwareStatus({ hardware }: { hardware: Hardware }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusChip
        live={hardware.printer.connected}
        label={hardware.printer.connected ? "Printer live" : "Printer off"}
        name={hardware.printer.name}
      />
      <StatusChip
        live={hardware.scanner.connected}
        label={hardware.scanner.connected ? "Barcode live" : "Barcode off"}
        name={hardware.scanner.name}
      />
    </div>
  );
}

function StatusChip({ live, label, name }: { live: boolean; label: string; name?: string }) {
  return (
    <span
      title={name || label}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${
        live ? "bg-emerald-500/20 text-emerald-200" : "bg-white/10 text-white/70"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-300" : "bg-surface-50/40"}`} />
      {label}
    </span>
  );
}

export function HardwareSetup({ hardware, compact = false }: { hardware: Hardware; compact?: boolean }) {
  const body = compact ? (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-surface-200 bg-white px-3 py-2">
      <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-surface-400">Hardware</span>
      <Button
        type="button"
        className="h-9 px-3 py-1.5 text-xs"
        disabled={hardware.busy === "printer"}
        onClick={() => hardware.setHelp("printer")}
      >
        <Printer size={14} />
        {hardware.busy === "printer" ? "Opening…" : hardware.printer.connected ? "Printer" : "Connect printer"}
      </Button>
      <LiveText connected={hardware.printer.connected} name={hardware.printer.name} fallback="Printer off" />
      <Button
        type="button"
        variant="copper"
        className="h-9 px-3 py-1.5 text-xs"
        disabled={hardware.busy === "scanner"}
        onClick={() => hardware.setHelp("scanner")}
      >
        <Barcode size={14} />
        {hardware.busy === "scanner" ? "Opening…" : hardware.scanner.connected ? "Scanner" : "Connect scanner"}
      </Button>
      <LiveText connected={hardware.scanner.connected} name={hardware.scanner.name} fallback="Scanner off" />
    </div>
  ) : (
    <div className="mb-4 grid gap-3 sm:grid-cols-2">
      <div className="card p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-900 text-white">
            <Printer size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">1. Connect printer here</p>
            <p className="mt-0.5 text-xs text-surface-400">Turn the receipt printer on. Pick it from the list so every sale prints on that machine.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" disabled={hardware.busy === "printer"} onClick={() => hardware.setHelp("printer")}>
                {hardware.busy === "printer" ? "Opening…" : hardware.printer.connected ? "Change printer" : "Connect printer"}
              </Button>
              <LiveText connected={hardware.printer.connected} name={hardware.printer.name} fallback="Not connected" />
            </div>
          </div>
        </div>
      </div>
      <div className="card p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-500 text-surface-900">
            <Barcode size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">2. Connect barcode reader here</p>
            <p className="mt-0.5 text-xs text-surface-400">Plug in the scanner. Each scan adds that product. The next scan adds the next one.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button type="button" variant="copper" disabled={hardware.busy === "scanner"} onClick={() => hardware.setHelp("scanner")}>
                {hardware.busy === "scanner" ? "Opening…" : hardware.scanner.connected ? "Change reader" : "Connect barcode"}
              </Button>
              <LiveText connected={hardware.scanner.connected} name={hardware.scanner.name} fallback="Not connected" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {body}
      <Modal open={hardware.help === "printer"} title="Connect printer" onClose={() => hardware.setHelp(null)}>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-surface-700">
          <li>Plug in the receipt printer, turn it on, and install its Windows driver if this is the first time.</li>
          <li>Choose that printer below. Sales will print on it.</li>
        </ol>
        {hardware.osPrinters.length ? (
          <div className="mt-4 space-y-2">
            {hardware.osPrinters.map((row) => {
              const selected = hardware.printer.connected && hardware.printer.name === row.name;
              return (
                <button
                  key={row.name}
                  type="button"
                  onClick={() => hardware.choosePrinter(row.name)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm ${
                    selected ? "border-emerald-600 bg-emerald-50 text-emerald-950" : "border-surface-200 bg-white hover:border-brand-400"
                  }`}
                >
                  <span className="min-w-0 break-words font-medium">{row.name}</span>
                  <span className="shrink-0 text-[11px] text-surface-400">{selected ? "Selected" : row.isDefault ? "Default" : "Use"}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-xs text-surface-400">No printer is installed yet. Turn it on, then press refresh.</p>
        )}
        <Button className="mt-4 w-full" disabled={hardware.busy === "printer"} onClick={() => hardware.connectPrinter()}>
          {hardware.busy === "printer" ? "Looking…" : hardware.osPrinters.length ? "Refresh printers" : "Choose printer"}
        </Button>
      </Modal>
      <Modal open={hardware.help === "scanner"} title="Connect barcode reader" onClose={() => hardware.setHelp(null)}>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-surface-700">
          <li>Plug the barcode reader into the computer. It types like a keyboard, so no extra driver is needed.</li>
          <li>Open the sale screen and scan a product. That item is added to the bill.</li>
          <li>Scan the next product. It is added too. Scanning the same item again increases the quantity.</li>
        </ol>
        <p className="mt-3 text-xs text-surface-400">When a scan is seen, a green alert will say: Barcode reader connected.</p>
        <Button className="mt-4 w-full" variant="copper" disabled={hardware.busy === "scanner"} onClick={() => hardware.connectScanner()}>
          {hardware.busy === "scanner" ? "Waiting…" : "Choose barcode reader"}
        </Button>
      </Modal>
    </>
  );
}

function LiveText({ connected, name, fallback }: { connected: boolean; name?: string; fallback: string }) {
  return (
    <p className={`text-xs ${connected ? "text-emerald-700" : "text-surface-400"}`}>
      {connected ? `Live · ${name || "Connected"}` : fallback}
    </p>
  );
}
