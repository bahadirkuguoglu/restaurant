'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { Bell, ShoppingBag, Plus, Minus, CheckCircle2, UtensilsCrossed } from 'lucide-react';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  is_available: boolean;
}

interface CartItem {
  item: MenuItem;
  quantity: number;
  note: string;
}

export default function MasaPage() {
  const params = useParams();
  const masaNo = String(params?.id ?? '1');

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('Tümü');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [callingWaiter, setCallingWaiter] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const fetchMenu = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('menu_items')
        .select('*')
        .eq('is_available', true)
        .order('category', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        setErrorMessage('Menü yüklenirken hata oluştu: ' + error.message);
      } else {
        setMenuItems(data || []);
      }
      setLoading(false);
    };

    fetchMenu();
  }, []);

  const categories = ['Tümü', ...Array.from(new Set(menuItems.map((m) => m.category || 'Diğer')))];

  const filteredItems =
    selectedCategory === 'Tümü'
      ? menuItems
      : menuItems.filter((m) => (m.category || 'Diğer') === selectedCategory);

  const addToCart = (item: MenuItem) => {
    setStatusMessage(null);
    setErrorMessage(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { item, quantity: 1, note: '' }];
    });
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const updateNote = (id: string, note: string) => {
    setCart((prev) => prev.map((c) => (c.item.id === id ? { ...c, note } : c)));
  };

  const totalAmount = cart.reduce((sum, c) => sum + Number(c.item.price) * c.quantity, 0);

  const handleSendOrder = async () => {
    if (cart.length === 0) return;
    setSubmittingOrder(true);
    setStatusMessage(null);
    setErrorMessage(null);

    const payload = {
      table_number: masaNo,
      status: 'pending',
      total_price: totalAmount,
      items: cart.map((c) => ({
        id: c.item.id,
        name: c.item.name,
        price: c.item.price,
        quantity: c.quantity,
        note: c.note.trim() || null,
      })),
    };

    const { error } = await supabase.from('orders').insert([payload]);

    setSubmittingOrder(false);
    if (error) {
      setErrorMessage('Sipariş gönderilemedi: ' + error.message);
    } else {
      setCart([]);
      setStatusMessage(`Masa ${masaNo} için siparişiniz mutfağa/panele iletildi!`);
    }
  };

  const handleCallWaiter = async () => {
    setCallingWaiter(true);
    setStatusMessage(null);
    setErrorMessage(null);

    const { error } = await supabase.from('table_calls').insert([
      {
        table_number: masaNo,
        status: 'calling',
      },
    ]);

    setCallingWaiter(false);
    if (error) {
      setErrorMessage('Garson çağrısı gönderilemedi: ' + error.message);
    } else {
      setStatusMessage(`Masa ${masaNo} için garson çağrısı iletildi.`);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 pb-36">
      {/* Üst Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-stone-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="bg-amber-600 text-white p-2 rounded-xl">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">Masa {masaNo}</h1>
            <p className="text-xs text-stone-500">Dijital Menü & Sipariş</p>
          </div>
        </div>

        <button
          onClick={handleCallWaiter}
          disabled={callingWaiter}
          className="flex items-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 font-medium text-sm px-3.5 py-2 rounded-xl transition disabled:opacity-50"
        >
          <Bell className="w-4 h-4" />
          {callingWaiter ? 'Çağrılıyor...' : 'Garson Çağır'}
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        {statusMessage && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm">
            {errorMessage}
          </div>
        )}

        {/* Kategori Seçimi */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition ${
                selectedCategory === cat
                  ? 'bg-stone-900 text-white'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Menü Ürünleri */}
        {loading ? (
          <div className="text-center py-12 text-stone-500 text-sm">Menü yükleniyor...</div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-stone-200 text-stone-500 text-sm">
            Bu kategoride gösterilecek ürün bulunamadı.
          </div>
        ) : (
          <div className="grid gap-3">
            {filteredItems.map((item) => {
              const inCart = cart.find((c) => c.item.id === item.id);
              return (
                <div
                  key={item.id}
                  className="bg-white border border-stone-200 rounded-2xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold text-base">{item.name}</h2>
                      {item.category && (
                        <span className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full">
                          {item.category}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-sm text-stone-500">{item.description}</p>
                    )}
                    <p className="font-bold text-amber-700 pt-1">
                      {Number(item.price).toLocaleString('tr-TR')} ₺
                    </p>
                  </div>

                  {inCart ? (
                    <div className="flex items-center gap-2 bg-stone-100 rounded-xl p-1 shrink-0">
                      <button
                        onClick={() => updateQuantity(item.id, -1)}
                        className="p-1.5 hover:bg-white rounded-lg transition"
                        aria-label="Azalt"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-semibold text-sm w-5 text-center">
                        {inCart.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.id, 1)}
                        className="p-1.5 hover:bg-white rounded-lg transition"
                        aria-label="Artır"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(item)}
                      className="flex items-center gap-1 bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium px-3.5 py-2 rounded-xl shrink-0 transition"
                    >
                      <Plus className="w-4 h-4" />
                      Ekle
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Sepet & Not Alanı */}
        {cart.length > 0 && (
          <section className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-amber-600" />
              Sepetiniz
            </h3>

            <div className="space-y-3">
              {cart.map((c) => (
                <div key={c.item.id} className="border-b border-stone-100 pb-3 last:border-b-0 last:pb-0 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">
                      {c.quantity}x {c.item.name}
                    </span>
                    <span className="font-semibold">
                      {(Number(c.item.price) * c.quantity).toLocaleString('tr-TR')} ₺
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder="Ürün notu (ör. az acılı, sos ayrı)..."
                    value={c.note}
                    onChange={(e) => updateNote(c.item.id, e.target.value)}
                    className="w-full text-xs border border-stone-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Alt Sabit Sipariş Barı */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-stone-200 p-4 z-20">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-stone-500">Toplam Tutar</p>
              <p className="text-lg font-bold text-stone-900">
                {totalAmount.toLocaleString('tr-TR')} ₺
              </p>
            </div>
            <button
              onClick={handleSendOrder}
              disabled={submittingOrder}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-6 py-3 rounded-xl transition disabled:opacity-50"
            >
              {submittingOrder ? 'Gönderiliyor...' : 'Siparişi Gönder'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
