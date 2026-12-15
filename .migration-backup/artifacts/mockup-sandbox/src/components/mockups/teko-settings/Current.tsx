import React from "react";
import { Bell, CircleHelp, FileText, Globe2, Info, Pencil, Tag } from "lucide-react";
import "./_group.css";

const sections = [
  {
    title: "Préférences",
    rows: [
      { icon: Bell, title: "Notifications", help: "Suivi et informations importantes", trailing: "Activées" },
      { icon: Tag, title: "Offres promotionnelles", help: "Recevoir les nouvelles offres TEKO", trailing: "Activées" },
      { icon: Globe2, title: "Langue", help: "Langue de l’application", trailing: "Français" },
    ],
  },
  {
    title: "Compte et informations",
    rows: [
      { icon: Pencil, title: "Modifier mes informations" },
      { icon: FileText, title: "Conditions d’utilisation" },
      { icon: Info, title: "À propos de TEKO" },
      { icon: CircleHelp, title: "Contacter l’assistance" },
    ],
  },
];

function SettingRow({ icon: Icon, title, help, trailing }: { icon: any; title: string; help?: string; trailing?: string }) {
  return (
    <div className="flex min-h-[66px] items-center gap-3 border-b border-[#e6e2d7] px-3 last:border-b-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#eaf4d9] text-[#19352b]"><Icon size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-extrabold text-[#19352b]">{title}</span>
        {help && <span className="mt-1 block text-[12px] leading-4 text-[#718078]">{help}</span>}
      </span>
      {trailing && <span className="text-[12px] font-bold text-[#19352b]">{trailing}</span>}
      <span className="text-xl leading-none text-[#718078]">›</span>
    </div>
  );
}

export function Current() {
  return (
    <main className="min-h-screen bg-[#f7f9fb] font-sans text-[#19352b]">
      <header className="flex h-[72px] items-center gap-4 rounded-b-[25px] bg-[#19352b] px-5 text-white">
        <span className="text-2xl">‹</span><h1 className="m-0 flex-1 text-center text-[17px] font-extrabold">Paramètres</h1><span className="w-6" />
      </header>
      <div className="space-y-3 p-4 pb-8">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="mb-2 mt-2 text-[14px] font-black">{section.title}</h2>
            <div className="overflow-hidden rounded-[18px] border border-[#e6e2d7] bg-white px-2">
              {section.rows.map((row) => <SettingRow key={row.title} {...row} />)}
            </div>
          </section>
        ))}
        <p className="rounded-[14px] bg-[#eaf4d9] p-3 text-[12px] leading-[18px] text-[#19352b]">
          Les préférences et modifications sont conservées dans l’application pendant cette session. La synchronisation du compte sera ajoutée avec le service sécurisé.
        </p>
      </div>
    </main>
  );
}
