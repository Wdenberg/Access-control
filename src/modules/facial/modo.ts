export function modoSimulado() {
  return !process.env["CONTROL_ID_DEVICES"] &&
    (process.env.NODE_ENV === "test" || process.env["FACIAL_SIMULATION"] === "true" ||
      (process.env.NODE_ENV === "development" && process.env["FACIAL_SIMULATION"] !== "false"));
}
