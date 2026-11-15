import './_group.css';
import { MapPin, Star, Store } from 'lucide-react';

const products = [
  {
    name: 'Fauteuil en rotin',
    price: '38 000 FCFA',
    image: 'https://www.lomeplus.com/articles/20261011041954_tg8Jw2UiCJsAjZLc.jpg',
  },
  {
    name: 'Set de 6 assiettes',
    price: '12 500 FCFA',
    image: 'https://www.lomeplus.com/articles/20261015235318_7I5qehENUgK2Q436.jpg',
  },
];

export function Current() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-[390px] bg-white text-[#19352B]">
      <header className="flex h-14 items-center gap-3 border-b border-[#E6E2D7] bg-white px-4">
        <span aria-hidden="true" className="text-xl leading-none">‹</span>
        <span className="text-sm font-semibold">Boutique</span>
      </header>

      <section className="flex flex-col items-center gap-2 bg-[#19352B] px-6 pb-6 pt-7 text-center">
        <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#B9F36A] text-[#19352B]">
          <Store size={36} strokeWidth={2.3} />
        </div>
        <h1 className="m-0 max-w-full text-[22px] font-extrabold leading-7 text-white">Déco Togo</h1>
        <p className="m-0 text-xs font-bold text-[#D6DDD8]">Profil non certifié</p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-xs text-white/75">
          <span className="flex items-center gap-1">
            <Star size={13} fill="#F2BD53" color="#F2BD53" /> 4,4
          </span>
          <span className="flex items-center gap-1">
            <MapPin size={14} /> Lomé, Adidogomé
          </span>
        </div>
      </section>

      <div className="p-4">
        <section className="rounded-2xl border border-[#E6E2D7] bg-[#F7F9FB] p-4 text-center">
          <h2 className="mb-2 mt-0 text-[15px] font-extrabold text-[#19352B]">À propos de la boutique</h2>
          <p className="m-0 text-sm leading-[21px] text-[#718078]">Meubles et décoration artisanaux.</p>
        </section>

        <button
          type="button"
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#19352B] px-4 text-sm font-bold text-[#B9F36A]"
        >
          Demander la certification
        </button>

        <div className="mb-3 mt-5 flex items-center justify-between">
          <h2 className="m-0 text-lg font-extrabold">Produits de la boutique</h2>
          <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-[#EAF4D9] px-2 text-xs font-extrabold text-[#19352B]">
            {products.length}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {products.map((product) => (
            <article key={product.name} className="overflow-hidden rounded-[18px] border border-[#E6E2D7] bg-white p-2">
              <img className="h-[112px] w-full rounded-xl bg-[#F4F5F7] object-cover" src={product.image} alt="" />
              <p className="mb-1 mt-2 truncate text-xs font-bold">{product.name}</p>
              <span className="text-xs font-extrabold">{product.price}</span>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
