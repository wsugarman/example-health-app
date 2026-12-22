import type { PatientChart } from "../../../shared/types";
import { EncountersCard } from "./EncountersCard";
import { ImmunizationsCard } from "./ImmunizationsCard";
import { LabsCard } from "./LabsCard";
import { MedicationsCard } from "./MedicationsCard";
import { NotesCard } from "./NotesCard";
import { ProblemsCard } from "./ProblemsCard";
import { VitalsCard } from "./VitalsCard";

/** The patient chart: one card per section. Add new sections here. */
export function ChartView({ chart }: { chart: PatientChart }) {
  return (
    <div className="chart-grid">
      <MedicationsCard medications={chart.medications} />
      <ImmunizationsCard immunizations={chart.immunizations} />
      <ProblemsCard conditions={chart.conditions} />
      <VitalsCard vitals={chart.vitals} />
      <EncountersCard encounters={chart.encounters} />
      <LabsCard labs={chart.labs} />
      <NotesCard notes={chart.notes} />
    </div>
  );
}
