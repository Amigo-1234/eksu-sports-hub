/** Official club crests supplied by the teams, keyed by team id (files in /public/crests). */
export const CRESTS: Record<string, string> = {
  "ba491626-54fc-40a8-8817-d3f2eb7e04a1": "/crests/irpm-titans.png", // IRPM Titans FC
  "d597851c-1e9f-482b-b395-10f8b13b61ff": "/crests/elite-rovers-fc.png", // Elite Rovers FC
  "8ea17ace-b6e7-4062-871b-c34a656d466b": "/crests/cem-fc.png", // CEM FC (200L)
  "d6dcf7f9-a862-44d7-8e1c-17c310d2e55f": "/crests/levator-fc.png", // Levator FC
  "aba0ecc7-985c-438e-a096-31efd54b2839": "/crests/gev-fc.png", // Grace Ebun Villa FC (GEV FC)
  "ad5919a6-4531-49cd-8513-ab4a75826a54": "/crests/eksu-galacticos-fc-2.png", // EKSU Galacticos FA
  "72c7cdcb-91d7-4532-bcb1-cc2fd4bc96df": "/crests/dynasty-fc.png", // Dynasty FC (History & International Studies 200L)
  "d9bb0139-97ca-460f-b170-92930e3cf80c": "/crests/pessans-eksu.png", // PESSANS EKSU
  "86bbbac3-c2f8-4599-b476-beed5f6e6d10": "/crests/napcss-fuoye.png", // NAPCSS FUOYE
  "d6c9d32f-5073-4def-9f66-42f5549a57e9": "/crests/fsf-eksu.png", // FSF EKSU (NaFFS)
  "540f74d9-538c-43ef-b483-4f6ff3f10c46": "/crests/dm-greeners.png", // DM Greeners
  "e95b26a1-4a64-4f34-941b-e3bb94a78efc": "/crests/downfall-fc.png", // Downfall FC
  "c58f765e-52a0-4d03-93fa-8e48cf94cdcf": "/crests/khe.png", // KHE
  "e439404f-fc81-4afb-8cd7-db16d8c76fa6": "/crests/ptsa-fc.png", // PTSA FC
  "75d6982a-1e7f-458d-bf31-9aa5769e5934": "/crests/gsf-eksu.png", // GSF EKSU
  "5ac39bb1-3275-46d8-80e1-5eeded538dc9": "/crests/civil-500l.png", // Civil 500L
  "89738187-3ea6-483c-a3de-ed0555190dc3": "/crests/finance-elite-fc.png", // Finance Elite FC
  "ab797ca0-f075-4455-8066-df309cb73dd3": "/crests/juris-convoy.png", // JURIS CONVOY
  "cd64556b-9592-481f-950b-1389daae5b38": "/crests/mechanical-500-level.png", // Mechanical 500 Level
  "aff30676-4a89-40e0-bc8a-21c9a5cb64f5": "/crests/internationalist-fc.png", // Internationalist FC
  "e882ef37-b018-413e-933e-c16ef3393187": "/crests/neuronerds-fc.png", // Neuronerds FC
  "38a0bc6b-50b4-43ea-a11c-17c01492f214": "/crests/physio-pheonix-fc.png", // Physio Pheonix FC
  "76a78e23-9a71-4aec-a2fd-9f044b27441f": "/crests/royal-pheonix-fc.png", // Royal Pheonix FC
  "5183391e-766b-4769-83bb-77d005a092db": "/crests/diplomat-fc.png", // DIPLOMAT FC
  "7a199427-0268-4b7e-a5d9-d4fc6af0309d": "/crests/unquestionable-fc.png", // Unquestionable FC
  // ENS Unity Cup 2026: cut from the organisers' official match posters.
  "46565813-28fd-4ed5-8324-ac075d584f4e": "/crests/fountain-fc.png", // Fountain FC
  "7197515d-ae2b-4b93-9a21-e22c7df68fcd": "/crests/aduralere-fc.png", // Aduralere FC
  "c701bd45-fcc9-43ab-a0d5-0771198b1f95": "/crests/surprise-fc.png", // Surprise FC
  "098e7f6b-0c24-49e1-9237-f17475722191": "/crests/bellatores-sc.png", // Bellatores Sports Club
  // Logos supplied by the ENS Unity Cup coordinator (crest artwork reads "Igede Rising
  // Football Club" and "De-Light Football Club · ADK"; team names follow the group list).
  "044b8cba-33b8-4873-8585-c6bc3b01b3b9": "/crests/igede-fc.png", // Igede FC
  "4404525d-4669-4b63-8e78-b4adbfae993d": "/crests/de-light-fa.png", // De-Light Football Academy
  "d96475f2-376d-4a94-8b36-6a3be07b86ce": "/crests/eksuth-fc.png", // EKSUTH FC (from the ENS Unity Cup poster)
};

export const crestFor = (teamId: string | undefined): string | undefined => (teamId ? CRESTS[teamId] : undefined);

/** The team's crest: one uploaded from the admin dashboard first, else a built-in file. */
export const crestOf = (team: { id?: string; crest?: string }): string | undefined => team.crest ?? crestFor(team.id);
