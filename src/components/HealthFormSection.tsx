import type { HealthQuestionnaire } from '../types/models';

interface HealthFormSectionProps {
  value: HealthQuestionnaire;
  onChange: (next: HealthQuestionnaire) => void;
}

interface YesNoRowProps {
  question: string;
  helper?: string;
  checked: boolean;
  onToggle: (val: boolean) => void;
  detailValue?: string;
  detailPlaceholder?: string;
  onDetailChange?: (text: string) => void;
}

function YesNoRow({
  question,
  helper,
  checked,
  onToggle,
  detailValue,
  detailPlaceholder,
  onDetailChange,
}: YesNoRowProps) {
  return (
    <div
      className={`space-y-2 rounded-2xl border p-3 transition ${
        checked
          ? 'border-amber-500/40 bg-amber-500/10'
          : 'border-zinc-800 bg-zinc-950/60'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-zinc-100">{question}</p>
          {helper && <p className="text-[11px] text-zinc-400">{helper}</p>}
        </div>
        <div className="flex shrink-0 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
          <button
            type="button"
            onClick={() => onToggle(false)}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
              !checked ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500'
            }`}
          >
            No
          </button>
          <button
            type="button"
            onClick={() => onToggle(true)}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
              checked ? 'bg-amber-500 text-zinc-950' : 'text-zinc-500'
            }`}
          >
            Sí
          </button>
        </div>
      </div>

      {checked && onDetailChange && (
        <input
          type="text"
          value={detailValue ?? ''}
          onChange={(e) => onDetailChange(e.target.value)}
          placeholder={detailPlaceholder || 'Detalla aquí...'}
          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
        />
      )}
    </div>
  );
}

export function HealthFormSection({ value, onChange }: HealthFormSectionProps) {
  return (
    <div className="space-y-2.5">
      <YesNoRow
        question="Tensión alta"
        checked={value.highBloodPressure}
        onToggle={(highBloodPressure) =>
          onChange({ ...value, highBloodPressure })
        }
        detailValue={value.highBloodPressureDetail}
        detailPlaceholder="Detalle o medicación para la tensión..."
        onDetailChange={(highBloodPressureDetail) =>
          onChange({ ...value, highBloodPressureDetail })
        }
      />

      <YesNoRow
        question="Problemas cardíacos"
        helper="Cardiopatías, marcapasos, anticoagulantes..."
        checked={value.heartProblems}
        onToggle={(heartProblems) => onChange({ ...value, heartProblems })}
        detailValue={value.heartProblemsDetail}
        detailPlaceholder="Indica detalle o medicación..."
        onDetailChange={(heartProblemsDetail) =>
          onChange({ ...value, heartProblemsDetail })
        }
      />

      <YesNoRow
        question="Epilepsia"
        checked={value.epilepsy}
        onToggle={(epilepsy) => onChange({ ...value, epilepsy })}
        detailValue={value.epilepsyDetail}
        detailPlaceholder="Indica detalle..."
        onDetailChange={(epilepsyDetail) =>
          onChange({ ...value, epilepsyDetail })
        }
      />

      <YesNoRow
        question="Alergias"
        helper="Látex, metales/níquel, pigmentos, anestésicos, jabones..."
        checked={value.allergies}
        onToggle={(allergies) => onChange({ ...value, allergies })}
        detailValue={value.allergiesDetail}
        detailPlaceholder="Especifica a qué tienes alergia..."
        onDetailChange={(allergiesDetail) =>
          onChange({ ...value, allergiesDetail })
        }
      />

      <YesNoRow
        question="VHS"
        checked={value.vhs}
        onToggle={(vhs) => onChange({ ...value, vhs })}
        detailValue={value.vhsDetail}
        detailPlaceholder="Indica detalle..."
        onDetailChange={(vhsDetail) => onChange({ ...value, vhsDetail })}
      />

      <YesNoRow
        question="Hepatitis"
        checked={value.hepatitis}
        onToggle={(hepatitis) => onChange({ ...value, hepatitis })}
        detailValue={value.hepatitisDetail}
        detailPlaceholder="Indica tipo o detalle..."
        onDetailChange={(hepatitisDetail) =>
          onChange({ ...value, hepatitisDetail })
        }
      />

      <YesNoRow
        question="Enfermedades de la piel (indica cuál)"
        helper="Psoriasis, dermatitis, queloides, problemas de cicatrización..."
        checked={value.skinConditions}
        onToggle={(skinConditions) => onChange({ ...value, skinConditions })}
        detailValue={value.skinConditionsDetail}
        detailPlaceholder="Indica qué enfermedad o afección de la piel..."
        onDetailChange={(skinConditionsDetail) =>
          onChange({ ...value, skinConditionsDetail })
        }
      />

      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-400">
          Otras observaciones médicas / medicación (opcional)
        </label>
        <input
          type="text"
          value={value.additionalNotes}
          onChange={(e) =>
            onChange({ ...value, additionalNotes: e.target.value })
          }
          placeholder="Ej. Embarazo, diabetes, medicación actual..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
        />
      </div>
    </div>
  );
}
