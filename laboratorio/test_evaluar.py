import unittest
from math import log

from laboratorio.evaluar import evaluate, instant


class EvaluationTests(unittest.TestCase):
    def setUp(self):
        self.cutoff = instant("2026-02-01T00:00:00Z")
        self.row = {
            "evento": "liga-1/42", "modelo": "elo", "resultado": "L",
            "inicio": "2026-02-02T00:00:00Z", "emitido": "2026-02-01T12:00:00Z",
            "entrenado_hasta": "2026-01-31T00:00:00Z", "probabilidades": {"L": .75, "V": .25},
        }
        self.reference = {**self.row, "modelo": "uniforme", "probabilidades": {"L": .5, "V": .5}}

    def test_metrics_compare_models_on_same_events(self):
        report = evaluate([self.row, self.reference, {**self.row, "evento": "liga-1/43"}], self.cutoff, "uniforme")
        self.assertEqual(report["muestra_comun"], 1)
        self.assertEqual(report["modelos"]["elo"]["disponibles"], 2)
        self.assertAlmostEqual(report["modelos"]["elo"]["brier_multiclase"], .125)
        self.assertAlmostEqual(report["modelos"]["elo"]["log_loss"], -log(.75))
        self.assertEqual(report["modelos"]["elo"]["calibracion"][0]["frecuencia_observada"], 1)

    def test_rejects_leakage_and_duplicate_predictions(self):
        for bad in [{**self.row, "emitido": self.row["inicio"]},
                    {**self.row, "entrenado_hasta": self.row["emitido"]}, self.row]:
            with self.assertRaises(ValueError):
                evaluate([self.row, self.reference, bad], self.cutoff, "uniforme")


if __name__ == "__main__":
    unittest.main()
