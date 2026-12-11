"""Evalúa probabilidades congeladas en JSONL, en un conjunto temporal común."""
import argparse
from datetime import datetime
import json
from math import isclose, isfinite, log


def instant(value):
    result = datetime.fromisoformat(value)
    if result.utcoffset() is None:
        raise ValueError("Las fechas requieren zona horaria.")
    return result


def evaluate(rows, cutoff, reference):
    models = {}
    outcomes = {}
    for row in rows:
        event = row["evento"]
        kickoff = instant(row["inicio"])
        if kickoff < cutoff:
            continue
        if not instant(row["entrenado_hasta"]) < cutoff <= instant(row["emitido"]) < kickoff:
            raise ValueError(f"Ventana temporal inválida para {event}.")
        outcome = row["resultado"]
        probabilities = row["probabilidades"]
        if outcome not in probabilities or len(probabilities) < 2 or any(
            isinstance(p, bool) or not isfinite(p) or not 0 <= p <= 1
            for p in probabilities.values()
        ) or not isclose(sum(probabilities.values()), 1, abs_tol=1e-8):
            raise ValueError(f"Distribución inválida para {event}.")
        signature = (kickoff, outcome, frozenset(probabilities))
        if event in outcomes and outcomes[event] != signature:
            raise ValueError(f"Evento, mercado o resultado incompatible para {event}.")
        outcomes[event] = signature
        model = models.setdefault(row["modelo"], {})
        if event in model:
            raise ValueError(f"Pronóstico duplicado para {event}.")
        model[event] = (outcome, probabilities)

    if reference not in models:
        raise ValueError("Falta el modelo de referencia.")
    common = set.intersection(*(set(model) for model in models.values()))
    if not common:
        raise ValueError("No hay eventos comparables después del corte.")
    return {
        "muestra_comun": len(common),
        "referencia": reference,
        "modelos": {
            name: {"disponibles": len(model), **scores([model[event] for event in sorted(common)])}
            for name, model in sorted(models.items())
        },
    }


def scores(rows):
    brier = log_loss = 0.0
    bins = {}
    for outcome, probabilities in rows:
        brier += sum((p - (category == outcome)) ** 2 for category, p in probabilities.items())
        log_loss -= log(max(probabilities[outcome], 1e-15))
        for category, probability in probabilities.items():
            key = (category, min(9, int(probability * 10)))
            bucket = bins.setdefault(key, [0, 0.0, 0])
            bucket[0] += 1
            bucket[1] += probability
            bucket[2] += category == outcome
    return {
        "brier_multiclase": brier / len(rows),
        "log_loss": log_loss / len(rows),
        "calibracion": [
            {"clase": category, "intervalo": index, "n": n,
             "media_estimada": total / n, "frecuencia_observada": hits / n}
            for (category, index), (n, total, hits) in sorted(bins.items())
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archivo", help="Pronósticos y resultados en formato JSONL")
    parser.add_argument("--corte", required=True, help="Inicio de evaluación en ISO 8601")
    parser.add_argument("--referencia", required=True, help="Modelo de referencia incluido en el archivo")
    args = parser.parse_args()
    with open(args.archivo, encoding="utf8") as source:
        report = evaluate((json.loads(line) for line in source if line.strip()), instant(args.corte), args.referencia)
    print(json.dumps(report, ensure_ascii=False, indent=2))
