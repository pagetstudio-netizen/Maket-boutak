import './_group.css';
import { ShieldCheck, Star, Store } from 'lucide-react';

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

export function Current() {
  return (
    <main className="min-h-screen bg-white">
      <header className="flex h-14 items-center gap-3 border-b border-[#E6E2D7] bg-white px-4">
        <span aria-hidden="true" className="text-xl leading-none">‹</span>
        <span className="text-sm font-semibold">Boutique</span>
      </header>

      <section className="flex flex-col items-center gap-2 bg-[#19352B] px-6 py-6 text-center">
        <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#B9F36A]">
          <Store size={36} strokeWidth={2.3} />
        </div>
        <h1 className="m-0 text-[22px] font-extrabold leading-7 text-white">Boutique Akossiwa</h1>
        <div className="flex items-center gap-1 rounded-[10px] bg-[#B9F36A] px-2 py-1 text-[11px] font-bold text-[#19352B]">
          <ShieldCheck size={12} />
          Vendeur certifié
        </div>
        <div className="mt-1 flex items-center gap-3 text-xs text-white/75">
          <span className="flex items-center gap-1"><Star size={13} fill="#F5B301" color="#F5B301" /> 4,8</span>
          <span>Lomé, Bè</span>
        </div>
      </section>

      <div className="p-4">
        <p className="m-0 text-sm leading-[21px] text-[#718078]">
          Mode et pagnes créés par des couturières togolaises.
        </p>
        <h2 className="mb-3 mt-6 text-lg font-extrabold">Produits (13)</h2>
        <div className="grid grid-cols-2 gap-3">
          {products.map((product) => (
            <article key={product.name} className="overflow-hidden rounded-[18px] border border-[#E6E2D7] bg-white p-2 shadow-sm">
              <img className="h-[112px] w-full rounded-xl object-cover" src={product.image} alt="" />
              <p className="mb-1 mt-2 truncate text-xs font-bold">{product.name}</p>
              <span className="text-xs font-extrabold">{product.price}</span>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
