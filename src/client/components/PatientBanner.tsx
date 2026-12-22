import type { AllergyItem, PatientDemographics } from "../../shared/types";
import { capitalize, formatDate, initials } from "../format";

interface PatientBannerProps {
  patient: PatientDemographics;
  allergies: AllergyItem[];
}

export function PatientBanner({ patient, allergies }: PatientBannerProps) {
  return (
    <section className="patient-banner" aria-label="Patient summary">
      <span className="avatar avatar-large" aria-hidden="true">
        {initials(patient.name)}
      </span>
      <div className="patient-banner-main">
        <h2 className="patient-name">{patient.name}</h2>
        <p className="patient-banner-facts">
          {patient.age} y · {capitalize(patient.gender)} · DOB {formatDate(patient.birthDate)} · MRN{" "}
          {patient.mrn}
        </p>
        <p className="patient-banner-details">
          {[
            patient.primaryCareProvider && `PCP: ${patient.primaryCareProvider}`,
            patient.preferredLanguage && `Language: ${patient.preferredLanguage}`,
            patient.phone,
            patient.address,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="allergy-chips" aria-label="Allergies">
        {allergies.length === 0 ? (
          <span className="chip chip-ok">No known allergies</span>
        ) : (
          allergies.map((allergy) => (
            <span
              key={allergy.id}
              className={allergy.criticality === "high" ? "chip chip-danger" : "chip chip-warning"}
              title={allergy.reactions.join(", ")}
            >
              ⚠ {allergy.substance}
              {allergy.reactions.length > 0 && ` — ${allergy.reactions.join(", ")}`}
            </span>
          ))
        )}
      </div>
    </section>
  );
}
