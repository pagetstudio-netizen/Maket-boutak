import React from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Flower2,
  Home,
  MapPin,
  Phone,
  Plus,
  Save,
  Shirt,
  Store,
  Utensils,
} from 'lucide-react';
import './_group.css';

const iconOptions = [
  ['Boutique', Store],
  ['Mode', Shirt],
  ['Restauration', Utensils],
  ['Maison', Home],
  ['Fleurs', Flower2],
];
const colors = ['#B9F36A', '#F2BD53', '#E87967', '#7DABB4', '#A899C8', '#E9955D'];

function Field({ label, placeholder, area = false }: { label: string; placeholder: string; area?: boolean }) {
  return (
    <label className="old-field">
      <span>{label}</span>
      <div className={area ? 'old-input old-area' : 'old-input'}>{placeholder}</div>
    </label>
  );
}

export function Current() {
  return (
    <main className="old-shop">
      <header className="old-header"><ArrowLeft size={19} /><strong>Ma boutique</strong></header>
      <div className="old-content">
        <div className="old-notice"><strong>Création possible sans KYC</strong><span>Le KYC ne bloque pas la création de cette boutique de test. Elle reste un brouillon local, privé et non synchronisé.</span></div>
        <div className="old-preview">
          <span className="old-shop-icon"><Store size={26} /></span>
          <div><strong>Savonnerie Afi</strong><small>Lomé · Brouillon</small></div>
          <ChevronRight size={17} />
        </div>
        <h2>Identité de la boutique</h2>
        <Field label="Nom de la boutique *" placeholder="Savonnerie Afi" />
        <Field label="Description détaillée" placeholder="Présentez vos produits, votre savoir-faire…" area />
        <small className="old-counter">146/800 caractères</small>

        <h3>Icône de la boutique</h3>
        <div className="old-icon-row">{iconOptions.map(([label, Icon], index) => <span className={`old-icon-option ${index === 0 ? 'selected' : ''}`} key={label as string}><Icon size={20} /></span>)}</div>
        <h3>Couleur de l’icône</h3>
        <div className="old-color-row">{colors.map((color, index) => <span key={color} className={index === 0 ? 'old-color selected' : 'old-color'} style={{ backgroundColor: color }}>{index === 0 && <Check size={15} />}</span>)}</div>

        <h2>Coordonnées</h2>
        <Field label="Téléphone" placeholder="+228 90 00 00 00" />
        <Field label="WhatsApp" placeholder="+228…" />
        <Field label="Adresse e-mail" placeholder="boutique@exemple.tg" />

        <h2>Adresse et localisation</h2>
        <div className="old-location"><MapPin size={18} /><span>L’adresse peut être saisie à la main. La position du téléphone est facultative.</span></div>
        <button className="old-location-button" type="button"><MapPin size={17} />Utiliser la position du téléphone</button>
        <Field label="Ville ou commune *" placeholder="Lomé" />
        <Field label="Quartier" placeholder="Ex. Bè-Klikamé" />
        <Field label="Rue et numéro" placeholder="Ex. Rue des Écoles, n° 12" />
        <Field label="Repère proche" placeholder="Ex. près du marché" />

        <h2>Réseaux sociaux</h2>
        <Field label="Facebook" placeholder="Lien ou nom de page" />
        <Field label="Instagram" placeholder="@votrecompte" />
        <Field label="TikTok" placeholder="@votrecompte" />
        <button className="old-save" type="button"><Save size={17} />Enregistrer le brouillon</button>
        <small className="old-footer">Enregistré uniquement en mémoire pendant cette session.</small>
      </div>
      <style>{`
        .old-shop { min-height:100vh;background:var(--teko-canvas);color:var(--teko-forest); }
        .old-header { position:sticky;top:0;z-index:4;display:flex;align-items:center;gap:13px;height:52px;padding:0 16px;border-bottom:1px solid var(--teko-line);background:white;font-size:14px; }
        .old-content { display:grid;gap:12px;padding:16px;padding-bottom:30px; }
        .old-notice { display:grid;gap:4px;padding:12px;border:1px solid #D9E7D4;border-radius:14px;background:#EFF6E8;font-size:11px;line-height:1.45; }
        .old-preview { display:flex;align-items:center;gap:11px;padding:13px;border:1px solid var(--teko-line);border-radius:17px;background:white; }
        .old-shop-icon { width:48px;height:48px;display:grid;place-items:center;border-radius:15px;background:var(--teko-green); }
        .old-preview div { flex:1;display:grid;gap:3px; }.old-preview strong { font-size:14px; }.old-preview small { color:var(--teko-muted);font-size:10px; }
        .old-content h2 { margin:6px 0 0;font-size:16px; }.old-content h3 { margin:4px 0 0;font-size:12px; }
        .old-field { display:grid;gap:6px;color:var(--teko-forest);font-size:11px;font-weight:700; }
        .old-input { min-height:46px;display:flex;align-items:center;padding:12px;border:1px solid var(--teko-line);border-radius:14px;background:white;color:#8A948F;font-size:12px;font-weight:400; }
        .old-area { min-height:82px;align-items:flex-start;line-height:1.4; }
        .old-counter { margin-top:-7px;text-align:right;color:var(--teko-muted);font-size:9px; }
        .old-icon-row,.old-color-row { display:flex;gap:8px;flex-wrap:wrap; }
        .old-icon-option { width:42px;height:42px;display:grid;place-items:center;border:1px solid var(--teko-line);border-radius:13px;background:white; }
        .old-icon-option.selected { background:var(--teko-forest);color:var(--teko-green); }
        .old-color { width:30px;height:30px;display:grid;place-items:center;border:2px solid transparent;border-radius:11px;color:var(--teko-forest); }
        .old-color.selected { border-color:var(--teko-forest); }
        .old-location { display:flex;gap:8px;padding:11px;border-radius:13px;background:white;color:var(--teko-muted);font-size:11px;line-height:1.4; }
        .old-location-button,.old-save { min-height:46px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--teko-line);border-radius:14px;background:white;color:var(--teko-forest);font-size:12px;font-weight:800; }
        .old-save { margin-top:5px;border-color:var(--teko-forest);background:var(--teko-forest);color:white; }
        .old-footer { color:var(--teko-muted);text-align:center;font-size:10px;line-height:15px; }
      `}</style>
    </main>
  );
}
