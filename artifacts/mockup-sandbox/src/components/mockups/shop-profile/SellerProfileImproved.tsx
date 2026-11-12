import './_group.css';
import { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  MapPin,
  MoreHorizontal,
  ShieldCheck,
  Star,
  Store,
} from 'lucide-react';

const products = [
  {
    name: 'Chemise brodée bazin riche',
    price: '25 000 FCFA',
    image: 'https://www.lomeplus.com/articles/20260818165256_JT4cnvFfBjXmDZvi.jpeg',
  },
  {
    name: 'Sandales en cuir artisanal',
    price: '9 000 FCFA',
    image: 'https://www.lomeplus.com/articles/20261021130453_sMqrrm8g4ILHaB88.jpeg',
  },
  {
    name: 'Sac à main wax',
    price: '15 000 FCFA',
    image: 'https://www.lomeplus.com/articles/20260804120632_yxDXedVcepnwpPji.jpg',
  },
  {
    name: 'Robe cocktail wax',
    price: '22 000 FCFA',
    image: 'https://www.lomeplus.com/articles/20261011041954_tg8Jw2UiCJsAjZLc.jpg',
  },
];

function ProductPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div className="flex h-full w-full items-center justify-center bg-[#e7eddf] text-[#54705f]" aria-label={alt}>
      <Store size={27} strokeWidth={1.5} />
    </div>
  ) : (
    <img
      src={src}
      alt={alt}
      className="h-full w-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}

export function SellerProfileImproved() {
  return (
    <main className="mx-auto min-h-[844px] w-full max-w-[390px] overflow-hidden bg-[#fbfaf6] text-[#19352b] shadow-[0_12px_44px_rgba(25,53,43,0.10)]">
      <header className="flex h-[58px] items-center justify-between border-b border-[#e6e2d7] bg-[#fbfaf6] px-5">
        <button type="button" aria-label="Retour" className="flex h-9 w-9 items-center justify-center rounded-full text-[#19352b]">
          <ArrowLeft size={20} strokeWidth={1.8} />
        </button>
        <span className="text-[14px] font-semibold tracking-[0.01em]">Vitrine boutique</span>
        <button type="button" aria-label="Plus d’options" className="flex h-9 w-9 items-center justify-center rounded-full text-[#19352b]">
          <MoreHorizontal size={21} />
        </button>
      </header>

      <section className="relative flex flex-col items-center bg-[#19352b] px-6 pb-[22px] pt-[25px] text-center">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[5px] bg-[#b9f36a]" />
        <div className="relative mb-3 flex h-[78px] w-[78px] items-center justify-center rounded-[26px] bg-[#b9f36a] text-[#19352b] ring-4 ring-white/10">
          <Store size={35} strokeWidth={1.8} />
          <span className="absolute -bottom-1 -right-1 flex h-[28px] w-[28px] items-center justify-center rounded-full border-[3px] border-[#19352b] bg-[#1877f2] text-white">
            <BadgeCheck size={17} strokeWidth={2.7} />
          </span>
        </div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.19em] text-[#b9f36a]">Vendeur local</p>
        <h1 className="m-0 text-center text-[25px] font-extrabold leading-[1.15] tracking-[-0.035em] text-[#fffdf5]">
          Boutique Akossiwa
        </h1>
        <div className="mt-3 flex items-center gap-2 rounded-full border border-[#78a9ff]/35 bg-[#1877f2]/15 px-3 py-[7px] text-[12px] font-semibold text-[#dceaff]">
          <ShieldCheck size={15} className="text-[#58a0ff]" strokeWidth={2.5} />
          Identité vérifiée
          <span className="h-1 w-1 rounded-full bg-[#58a0ff]" />
          <span className="text-[#a9caff]">Boutique certifiée</span>
        </div>
        <div className="mt-[17px] flex items-center justify-center gap-[18px] text-[12px] text-white/80">
          <span className="flex items-center gap-[5px]">
            <Star size={15} fill="#f2bd53" color="#f2bd53" />
            <strong className="font-bold text-white">4,8</strong>
            <span className="text-white/60">(avis clients)</span>
          </span>
          <span className="h-4 w-px bg-white/20" />
          <span className="flex items-center gap-[5px]">
            <MapPin size={14} className="text-[#b9f36a]" />
            Lomé, Bè
          </span>
        </div>
      </section>

      <section className="px-5 pb-[18px] pt-[19px]">
        <p className="mx-auto max-w-[315px] text-center text-[14px] leading-[1.55] text-[#52645a]">
          Mode et pagnes créés par des couturières togolaises.
        </p>
        <div className="mt-[14px] flex justify-center">
          <span className="flex items-center gap-[6px] rounded-full bg-[#eaf4d9] px-[12px] py-[7px] text-[12px] font-semibold text-[#42644c]">
            <MapPin size={14} />
            Lomé, Bè
          </span>
        </div>
      </section>

      <section className="px-5 pb-8">
        <div className="mb-[13px] flex items-end justify-between border-t border-[#e6e2d7] pt-[18px]">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7d8e80]">Sélection de la boutique</p>
            <h2 className="m-0 text-[19px] font-extrabold tracking-[-0.025em] text-[#19352b]">Nos produits <span className="font-medium text-[#8b968e]">(13)</span></h2>
          </div>
          <button type="button" className="mb-[2px] text-[12px] font-bold text-[#42644c]">Tout voir</button>
        </div>
        <div className="grid grid-cols-2 gap-[11px]">
          {products.map((product) => (
            <article key={product.name} className="overflow-hidden rounded-[16px] border border-[#e8e5dc] bg-white">
              <div className="relative h-[125px] overflow-hidden bg-[#e7eddf]">
                <ProductPhoto src={product.image} alt={product.name} />
              </div>
              <div className="px-[10px] pb-[11px] pt-[9px]">
                <p className="m-0 min-h-[32px] text-[12px] font-semibold leading-[16px] text-[#263c31]">{product.name}</p>
                <div className="mt-[7px] flex items-center justify-between">
                  <span className="text-[12px] font-extrabold tracking-[-0.015em] text-[#19352b]">{product.price}</span>
                  <span className="flex h-[25px] w-[25px] items-center justify-center rounded-full bg-[#eaf4d9] text-[#36543e]">
                    <ChevronRight size={14} />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
