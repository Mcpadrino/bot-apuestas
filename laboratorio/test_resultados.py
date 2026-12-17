"""Ensayo del cálculo independiente sin red, persistencia ni Telegram."""
import unittest
from unittest.mock import patch

import resultados


class Propuestas(unittest.TestCase):
    def test_sin_transporte_ni_repeticiones(self):
        row = dict(seleccion="Norte", creada="2026-01-01T12:00:00Z", anticipado=False)
        match = dict(evento="fixture-1", liga="soccer_prueba", terminado=True,
                     inicio="2026-01-01T14:00:00Z", local=dict(nombre="Norte", logo="local"),
                     visita=dict(nombre="Sur"))
        rows = [row, dict(row, evento="fixture-1"), dict(row, descartados=["fixture-1"])]
        with (patch.object(resultados.espn, "menciona", side_effect=lambda s, e: int(e["nombre"] in s)),
              patch.object(resultados.espn, "resultado_probable", return_value="pierde"),
              patch.object(resultados.espn, "ventajas", return_value=(0, 0)) as ventajas,
              patch.object(resultados, "enviar") as avisos,
              patch.object(resultados, "proponer") as escritor):
            self.assertEqual(list(resultados.propuestas(rows, [match])), [(row, match, "pierde", "local", "")])
            self.assertEqual(list(resultados.propuestas(rows, [dict(match, terminado=False)])), [])
            self.assertEqual(list(resultados.propuestas(rows, [dict(match, inicio="2025-01-01T12:00:00Z")])), [])
            ventajas.assert_not_called()
            avisos.assert_not_called()
            escritor.assert_not_called()
