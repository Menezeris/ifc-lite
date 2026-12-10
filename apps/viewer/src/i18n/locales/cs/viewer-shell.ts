/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import type { Catalogue } from '../../registry';

export const viewerShellCs = {
  "viewerShell.localIfcMemory.title": "Tento model může překročit dostupnou paměť",
  "viewerShell.localIfcMemory.continue": "Pokračovat v načítání",
  "viewerShell.localIfcMemory.description": "Tento model může potřebovat asi {estimated} GiB paměti. Prohlížeč hlásí nejvýše 8 GiB, takže dostupné paměti může být víc. Pokračování na zařízení s nedostatkem paměti může shodit tuto kartu. Zrušením toto načítání zastavíte, nebo použijte menší model či nativní CLI/server.",
  "viewerShell.star.title": "Líbí se vám IFC Lite?",
  "viewerShell.star.detail": "Hvězdička na GitHubu pomůže ostatním ho objevit.",
  "viewerShell.star.action": "Dát hvězdičku na GitHubu",
  "viewerShell.star.dismiss": "Natrvalo skrýt pozvánku na GitHub",
  "viewerShell.chunkError.loadFailed": "{label} se nepodařilo načíst",
  "viewerShell.chunkError.crashed": "{label} přestal fungovat",
  "viewerShell.chunkError.loadFailedDetail": "Obvykle to znamená, že se aplikace aktualizovala, zatímco byla karta otevřená.",
  "viewerShell.chunkError.crashedDetail": "Neočekávaná chyba zastavila jeho vykreslení.",
  "viewerShell.chunkError.reload": "Načíst znovu",
  "viewerShell.staleDeployment.notice": "Je k dispozici nová verze prohlížeče, pro pokračování stránku načtěte znovu.",
  "viewerShell.staleDeployment.offline": "Jste offline. Připojte se, abyste mohli pokračovat.",
  "viewerShell.staleDeployment.reconnected": "Připojení je obnoveno. Pro pokračování stránku načtěte znovu.",
  "viewerShell.staleDeployment.reopenPrompt": "Prohlížeč se aktualizoval na novou verzi a znovu se načetl. Pro pokračování znovu otevřete {files}.",
  "viewerShell.staleDeployment.reopenAction": "Otevřít soubor…",
  "viewerShell.hostConfig.errorTitle": "Prohlížeč se nepodařilo spustit",
  "viewerShell.hostConfig.errorBody": "Jeho nastavení se nepodařilo načíst, proto se nic nezobrazuje. Načtěte stránku znovu. Pokud se to opakuje, dejte vědět provozovatelům této stránky.",
  "viewerShell.hostConfig.viewerLoadTitle": "Prohlížeč se nepodařilo načíst",
  "viewerShell.hostConfig.viewerLoadBody": "Jeho programové soubory se nepodařilo stáhnout, proto se nic nezobrazuje. Načtěte stránku znovu. Pokud se to opakuje, dejte vědět provozovatelům této stránky.",
  "viewerShell.hostConfig.errorDetail": "Technický detail: {detail}",
  "viewerShell.chunkLabel.appearancePanel": "Panel vzhledu",
  "viewerShell.chunkLabel.chartsPanel": "Panel grafů",
  "viewerShell.chunkLabel.flowPanel": "Panel Flow",
  "viewerShell.chunkLabel.drawingPanel": "Panel výkresů",
  "viewerShell.chunkLabel.documentPanel": "Panel dokumentů",
  "viewerShell.chunkLabel.presentationPanel": "Panel prezentace",
  "viewerShell.chunkLabel.layersPanel": "Panel vrstev",
  "viewerShell.chunkLabel.mcpPage": "Stránka MCP",
  "viewerShell.chunkLabel.mcpPlayground": "Hřiště MCP",
  "viewerShell.chunkLabel.rteGpuWitness": "Svědek RTE GPU",
  "viewerShell.chunkLabel.registryModel": "Model registru",
  "viewerShell.dialog.close": "Zavřít",
  "viewerShell.dialog.confirmTitle": "Potvrdit akci",
  "viewerShell.dialog.promptTitle": "Zadejte hodnotu",
  "viewerShell.dialog.promptValue": "Hodnota",
  "viewerShell.dialog.cancel": "Zrušit",
  "viewerShell.dialog.confirm": "Potvrdit",
  "viewerShell.file.ifcxOverlayRequiresIfcx": "Překryvné soubory IFCX nelze přidat k modelům IFC4. Soubory IFCX načtěte samostatně.",
  "viewerShell.toast.dismiss": "Zavřít upozornění"
} satisfies Catalogue;
