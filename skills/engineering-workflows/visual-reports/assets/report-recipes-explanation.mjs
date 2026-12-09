import { section } from "./report-recipe-section.mjs";
import { graph, steps } from "./report-recipe-comparison-data.mjs";
import { timeline, metrics } from "./report-recipe-delivery-data.mjs";

export const explanationRecipes = [
  [
    "r07",
    () => [
      section(
        ["motion", "motion"],
        "Bewegung bewusst testen",
        { distance: 180, duration: 800, easing: "ease-out" },
        [
          "Bewegung startet nur nach Klick und kann pausiert und zurückgesetzt werden; kein Autoplay.",
        ],
      ),
      section(["explanation", "text"], "Statische Alternative", {
        paragraphs: [
          "Start: links. Ende: 180 Pixel rechts. Abspielen bleibt freiwillig; Pause, Fortsetzen und Zurücksetzen sind verfügbar. Reduced Motion verhindert die Animation.",
        ],
      }),
    ],
  ],
  [
    "r08",
    () => [
      section(["prototype", "prototype"], "Klickbarer Zustandsablauf", {
        states: ["Bereit", "In Prüfung", "Abgeschlossen"],
        initial: "Bereit",
        transitions: [
          { from: "Bereit", to: "In Prüfung", label: "Prüfung starten" },
          { from: "In Prüfung", to: "Abgeschlossen", label: "Prüfung abschließen" },
          { from: "In Prüfung", to: "Bereit", label: "Abbrechen" },
        ],
      }),
    ],
  ],
  [
    "r09",
    () => [
      section(["slides", "slides"], "Präsentation mit vollständiger Leseansicht", {
        slides: [
          {
            id: "question",
            title: "Welche Entscheidung steht an?",
            text: "Beispiel: Direktes Mapping oder vorherige Validierung?",
            caveats: ["Fiktive Entscheidung; keine reale Implementierungsfreigabe."],
          },
          {
            id: "evidence",
            title: "Welche Bedingungen gelten?",
            text: "Ungeprüfte Daten dürfen nicht still als vollständig behandelt werden.",
            caveats: [],
          },
          {
            id: "action",
            title: "Was ist der nächste Schritt?",
            text: "Datenstand prüfen und die gleiche Quelle in allen Formaten erhalten.",
            caveats: [],
          },
        ],
      }),
    ],
  ],
  [
    "r10",
    () => [
      section(["illustration", "graph"], "Ein Datenstand, drei Sichten", graph()),
      section(["caption", "text"], "Bildbeschreibung", {
        paragraphs: [
          "Die Quelle führt zum gemeinsamen Reportmodell. Daraus entstehen HTML, Markdown und JSON. Pfeile zeigen Ableitung, keine gemessene Verarbeitungsgeschwindigkeit.",
        ],
      }),
    ],
  ],
  [
    "r11",
    () => [
      section(["metrics", "metrics"], "Stand mit sichtbaren Lücken", metrics()),
      section(["actions", "steps"], "Nächste Schritte und Erfolgskriterien", steps()),
    ],
  ],
  [
    "r12",
    () => [
      section(["timeline", "timeline"], "Fiktiver Incident-Verlauf", timeline()),
      section(
        ["impact", "text"],
        "Auswirkung und Ursachenstatus",
        {
          paragraphs: [
            "Beispiel: Ein Datenimport wurde unterbrochen. Der Umfang ist noch nicht belegt; Ursache und Hypothese nicht verwechseln.",
          ],
        },
        ["Die Zeitangaben sind Demonstrationsdaten, keine echte Incident-Chronologie."],
      ),
      section(["followup", "steps"], "Wiederherstellung und Nachprüfung", steps()),
    ],
  ],
];
