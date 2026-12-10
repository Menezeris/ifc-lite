/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const viewerShellSk = {
  "viewerShell.localIfcMemory.title": "Tento model môže prekročiť dostupnú pamäť",
  "viewerShell.localIfcMemory.continue": "Pokračovať v načítaní",
  "viewerShell.localIfcMemory.description": "Tento model môže potrebovať asi {estimated} GiB pamäte. Prehliadač hlási najviac 8 GiB, takže dostupnej pamäte môže byť viac. Pokračovanie na zariadení s nedostatkom pamäte môže zhodiť túto kartu. Zrušením toto načítanie zastavíte, alebo použite menší model či natívne CLI/server.",
  "viewerShell.star.title": "Páči sa vám IFC Lite?",
  "viewerShell.star.detail": "Hviezdička na GitHube pomôže ostatným ho objaviť.",
  "viewerShell.star.action": "Dať hviezdičku na GitHube",
  "viewerShell.star.dismiss": "Natrvalo skryť pozvánku na GitHub",
  "viewerShell.chunkError.loadFailed": "{label} sa nepodarilo načítať",
  "viewerShell.chunkError.crashed": "{label} prestal fungovať",
  "viewerShell.chunkError.loadFailedDetail": "Zvyčajne to znamená, že sa aplikácia aktualizovala, kým bola karta otvorená.",
  "viewerShell.chunkError.crashedDetail": "Neočakávaná chyba zastavila jeho vykreslenie.",
  "viewerShell.chunkError.reload": "Načítať znova",
  "viewerShell.staleDeployment.notice": "Je dostupná nová verzia prehliadača, pre pokračovanie stránku načítajte znova.",
  "viewerShell.staleDeployment.offline": "Ste offline. Pripojte sa, aby ste mohli pokračovať.",
  "viewerShell.staleDeployment.reconnected": "Pripojenie je obnovené. Pre pokračovanie stránku načítajte znova.",
  "viewerShell.staleDeployment.reopenPrompt": "Prehliadač sa aktualizoval na novú verziu a znova sa načítal. Pre pokračovanie znova otvorte {files}.",
  "viewerShell.staleDeployment.reopenAction": "Otvoriť súbor…",
  "viewerShell.hostConfig.errorTitle": "Prehliadač sa nepodarilo spustiť",
  "viewerShell.hostConfig.errorBody": "Jeho nastavenia sa nepodarilo načítať, preto sa nič nezobrazuje. Načítajte stránku znova. Ak sa to opakuje, dajte vedieť prevádzkovateľom tejto stránky.",
  "viewerShell.hostConfig.viewerLoadTitle": "Prehliadač sa nepodarilo načítať",
  "viewerShell.hostConfig.viewerLoadBody": "Jeho programové súbory sa nepodarilo stiahnuť, preto sa nič nezobrazuje. Načítajte stránku znova. Ak sa to opakuje, dajte vedieť prevádzkovateľom tejto stránky.",
  "viewerShell.hostConfig.errorDetail": "Technický detail: {detail}",
  "viewerShell.chunkLabel.appearancePanel": "Panel vzhľadu",
  "viewerShell.chunkLabel.chartsPanel": "Panel grafov",
  "viewerShell.chunkLabel.flowPanel": "Panel Flow",
  "viewerShell.chunkLabel.drawingPanel": "Panel výkresov",
  "viewerShell.chunkLabel.documentPanel": "Panel dokumentov",
  "viewerShell.chunkLabel.presentationPanel": "Panel prezentácie",
  "viewerShell.chunkLabel.layersPanel": "Panel vrstiev",
  "viewerShell.chunkLabel.mcpPage": "Stránka MCP",
  "viewerShell.chunkLabel.mcpPlayground": "Ihrisko MCP",
  "viewerShell.chunkLabel.rteGpuWitness": "Svedok RTE GPU",
  "viewerShell.chunkLabel.registryModel": "Model registra",
  "viewerShell.dialog.close": "Zavrieť",
  "viewerShell.dialog.confirmTitle": "Potvrdiť akciu",
  "viewerShell.dialog.promptTitle": "Zadajte hodnotu",
  "viewerShell.dialog.promptValue": "Hodnota",
  "viewerShell.dialog.cancel": "Zrušiť",
  "viewerShell.dialog.confirm": "Potvrdiť",
  "viewerShell.file.ifcxOverlayRequiresIfcx": "Prekryvné súbory IFCX nemožno pridať k modelom IFC4. Súbory IFCX načítajte samostatne.",
  "viewerShell.toast.dismiss": "Zavrieť upozornenie"
} satisfies Catalogue;
