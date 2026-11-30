# Red cell transfusion: when to transfuse (standalone)

Same app as the toolkit tab "Red cell transfusion" (hospitalist-toolkit/tools/rbc/). launch.html → index.html.
Picks the Hb threshold by situation (70 g/L general, 80 pre-existing cardiovascular disease or hip fracture, 75 cardiac surgery, 100 acute MI, about 90 acute brain injury, 70 GI/variceal bleed with a 70-80 target for varices; Hb not the trigger in active bleeding, palliative care or sickle cell), symptoms override, active bleeding, anemia work-up before the first unit, alternatives (IV iron), single-unit ordering, TACO, irradiated products, reactions, indications pull-down, trials, note draft.
Scopes: Patient, Observation, MedicationRequest, Medication, Condition, Encounter (read).
Made-up patients: index.html?demo=1..8. UNVERIFIED decision support: verify against Island Health transfusion policy before clinical use.
