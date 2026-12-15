import './_group.css';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  MapPin,
  Star,
  Store,
  Tag,
} from 'lucide-react';

const products = [
  {
    id: 'fauteuil',
    name: 'Fauteuil en rotin',
    price: '38 000 FCFA',
    category: 'Maison',
    note: 'Tressé à la main',
    image: 'https://www.lomeplus.com/articles/20261011041954_tg8Jw2UiCJsAjZLc.jpg',
  },
  {
    id: 'assiettes',
    name: 'Set de 6 assiettes',
    price: '12 500 FCFA',
    category: 'Maison',
    note: 'Céramique décorée',
    image: 'https://www.lomeplus.com/articles/20261015235318_7I5qehENUgK2Q436.jpg',
  },
];

function ProductPhoto({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div className={`flex h-full w-full items-center justify-center bg-[#e7e4d8] text-[#61705f] ${className}`} aria-label={alt}>
      <Store size={28} strokeWidth={1.5} />
    </div>
  ) : (
    <img
      src={src}
      alt={alt}
      className={`h-full w-full object-cover ${className}`}
      onError={() => setFailed(true)}
    />
  );
}

export function SellerProfileImproved() {
  const [activeCategory, setActiveCategory] = useState('Tout');
  const visibleProducts = activeCategory === 'Tout'
    ? products
    : products.filter((product) => product.category === activeCategory);

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-[430px] overflow-hidden bg-[#f4f1e8] text-[#23382e] shadow-[0_16px_56px_rgba(35,56,46,0.12)]">
      <header className="relative z-10 flex h-[58px] items-center gap-3 border-b border-[#ded9ca] bg-[#f4f1e8] px-5">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ded9ca] text-[#23382e]">
          <ArrowLeft size={19} strokeWidth={1.8} />
        </span>
        <span className="text-sm font-semibold text-[#23382e]">Boutique</span>
      </header>

      <section className="relative">
        <div className="relative h-[212px] overflow-hidden bg-[#7a6952]">
          <ProductPhoto
            src={products[0].image}
            alt="Fauteuil en rotin de Déco Togo"
            className="absolute inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1e3027]/80 via-[#1e3027]/10 to-[#1e3027]/15" />
          <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/30 bg-[#f4f1e8]/90 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#34483a]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b85d3f]" />
            Maison · Lomé
          </div>
        </div>
        <div className="relative px-5 pb-5">
          <div className="-mt-[37px] flex items-end">
            <div className="flex h-[74px] w-[74px] items-center justify-center rounded-[23px] border-[4px] border-[#f4f1e8] bg-[#c4d18c] text-[#263a2e] shadow-[0_5px_18px_rgba(35,56,46,0.14)]">
              <Store size={31} strokeWidth={1.55} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <h1 className="m-0 font-serif text-[32px] leading-[1.08] tracking-[-0.045em] text-[#23382e]">Déco Togo</h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d7c7b6] bg-[#efe6dc] px-2.5 py-1 text-[10px] font-semibold text-[#79583f]">
              <CircleHelp size={12} strokeWidth={1.9} />
              Non certifié
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#5d695f]">
            <span className="inline-flex items-center gap-1.5">
              <Star size={14} fill="#b85d3f" color="#b85d3f" />
              <strong className="font-bold text-[#34483a]">4,4</strong>
            </span>
            <span className="h-3 w-px bg-[#d7d1c3]" />
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={14} strokeWidth={1.8} className="text-[#a45a3f]" />
              Lomé, Adidogomé
            </span>
          </div>
        </div>
      </section>

      <section className="mx-5 border-t border-[#dcd6c8] py-[18px]">
        <div className="flex items-start gap-4">
          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e8e2d2] text-[#a45a3f]">
            <Tag size={15} strokeWidth={1.7} />
          </div>
          <div>
            <p className="mb-1 mt-0 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8a7865]">À propos de la boutique</p>
            <p className="m-0 max-w-[310px] text-[14px] leading-[1.55] text-[#435449]">
              Meubles et décoration artisanaux.
            </p>
          </div>
        </div>
      </section>

      <section className="px-5 pb-8 pt-1">
        <div className="mb-4 flex items-end justify-between gap-2">
          <div>
            <p className="mb-1.5 mt-0 text-[10px] font-bold uppercase tracking-[0.17em] text-[#8a7865]">Sélection locale</p>
            <h2 className="m-0 font-serif text-[25px] leading-none tracking-[-0.035em] text-[#23382e]">Les objets de la maison</h2>
          </div>
          <span className="mb-0.5 shrink-0 rounded-full bg-[#e2e6d4] px-2.5 py-1.5 text-[11px] font-bold text-[#526454]">{visibleProducts.length} pièces</span>
        </div>
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filtrer par catégorie">
          {['Tout', ...Array.from(new Set(products.map((product) => product.category)))].map((category) => {
            const selected = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveCategory(category)}
                className={`shrink-0 rounded-full border px-4 py-2 text-[12px] font-semibold transition-colors ${selected
                  ? 'border-[#263a2e] bg-[#263a2e] text-[#f4f1e8]'
                  : 'border-[#d8d3c5] bg-transparent text-[#667267] hover:bg-[#e9e5d9]'}`}
              >
                {category}
              </button>
            );
          })}
        </div>
        {visibleProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {visibleProducts.map((product, index) => (
              <article key={product.id} className="group overflow-hidden rounded-[17px] border border-[#ded9cc] bg-[#fbf9f2]">
                <div className="relative h-[145px] overflow-hidden bg-[#e6e2d6]">
                  <ProductPhoto src={product.image} alt={product.name} className="transition-transform duration-500 group-hover:scale-[1.04]" />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-[#f4f1e8]/90 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#596653]">
                    0{index + 1} / 0{products.length}
                  </span>
                </div>
                <div className="px-3 pb-3 pt-3">
                  <p className="m-0 min-h-[34px] text-[12px] font-semibold leading-[17px] text-[#304336]">{product.name}</p>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-[12px] font-extrabold tracking-[-0.02em] text-[#23382e]">{product.price}</span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e7e8d9] text-[#526454]">
                      <ArrowUpRight size={14} strokeWidth={1.8} />
                    </span>
                  </div>
                  <p className="mb-0 mt-2 border-t border-[#e5e0d5] pt-2 text-[10px] text-[#8a7865]">{product.note}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#d8d3c5] px-5 py-10 text-center">
            <Store size={22} className="mx-auto text-[#8a7865]" />
            <p className="mb-0 mt-3 text-sm text-[#667267]">Aucun produit dans cette catégorie.</p>
          </div>
        )}
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-[#ded9cc] pt-4 text-[10px] font-medium uppercase tracking-[0.16em] text-[#8b8c7b]">
          <Check size={13} className="text-[#748460]" />
          Le commerce local, tout simplement
          <ChevronDown size={13} className="rotate-[-90deg]" />
        </div>
        <p className="mt-3 text-center text-[10px] leading-relaxed text-[#969184]">
          Informations de la boutique fournies par le vendeur.
        </p>
      </section>
    </main>
  );
}
