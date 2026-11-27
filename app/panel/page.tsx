'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Bell,
  ClipboardList,
  Utensils,
  Plus,
  Check,
  Clock,
  ChefHat,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface OrderItemDetail {
  id: string;
  name: string;
  price: number;
  quantity: number;
  note?: string | null;
}

interface OrderRow {
  id: string;
  table_number: string;
  status: string;
  total_price: number;
  items: OrderItemDetail[];
  created_at: string;
}

interface TableCallRow {
  id: string;
  table_number: string;
  status: string;
  created_at: string;
}

interface MenuItemRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  is_available: boolean;
}

const ORDER_STATUSES = ['pending', 'preparing', 'ready', 'delivered'] as const;

const statusLabel = (status: string) => {
  switch (status) {
    case 'pending':
      return 'Bekliyor';
    case 'preparing':
      return 'Hazırlanıyor';
    case 'ready':
      return 'Hazır';
    case 'delivered':
      return 'Teslim Edildi';
    default:
      return status;
  }
};

const statusBadgeClass = (status: string) => {
  switch (status) {
    case 'pending':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'preparing':
      return 'bg-blue-100 text-blue-900 border-blue-200';
    case 'ready':
      return 'bg-emerald-100 text-emerald-900 border-emerald-200';
    case 'delivered':
      return 'bg-stone-200 text-stone-700 border-stone-300';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
};

export default function PanelPage() {
  const [activeTab, setActiveTab] = useState<'orders' | 'menu'>('orders');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [calls, setCalls] = useState<TableCallRow[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Yeni ürün formu
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Ana Yemek');
  const [newPrice, setNewPrice] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    const [ordersRes, callsRes, menuRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase
        .from('table_calls')
        .select('*')
        .eq('status', 'calling')
        .order('created_at', { ascending: false }),
      supabase
        .from('menu_items')
        .select('*')
        .order('category', { ascending: true })
        .order('name', { ascending: true }),
    ]);

    if (!ordersRes.error && ordersRes.data) {
      setOrders(ordersRes.data as OrderRow[]);
    }
    if (!callsRes.error && callsRes.data) {
      setCalls(callsRes.data as TableCallRow[]);
    }
    if (!menuRes.error && menuRes.data) {
      setMenuItems(menuRes.data as MenuItemRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAllData();

    const channel = supabase
      .channel('restaurant-os-panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        loadAllData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_calls' }, () => {
        loadAllData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => {
        loadAllData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadAllData]);

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: string) => {
    const { error } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', orderId);

    if (!error) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
      setNotice(`Sipariş durumu "${statusLabel(nextStatus)}" olarak güncellendi.`);
    }
  };

  const handleResolveCall = async (callId: string) => {
    const { error } = await supabase
      .from('table_calls')
      .update({ status: 'resolved' })
      .eq('id', callId);

    if (!error) {
      setCalls((prev) => prev.filter((c) => c.id !== callId));
      setNotice('Garson çağrısı kapatıldı.');
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(newPrice);
    if (!newName.trim() || isNaN(numericPrice) || numericPrice <= 0) return;

    setAddingItem(true);
    const { data, error } = await supabase
      .from('menu_items')
      .insert([
        {
          name: newName.trim(),
          category: newCategory.trim() || 'Genel',
          price: numericPrice,
          description: newDesc.trim() || null,
          is_available: true,
        },
      ])
      .select()
      .single();

    setAddingItem(false);
    if (!error && data) {
      setMenuItems((prev) => [...prev, data as MenuItemRow]);
      setNewName('');
      setNewPrice('');
      setNewDesc('');
      setNotice(`"${data.name}" menüye eklendi.`);
    }
  };

  const handleToggleAvailability = async (item: MenuItemRow) => {
    const nextVal = !item.is_available;
    const { error } = await supabase
      .from('menu_items')
      .update({ is_available: nextVal })
      .eq('id', item.id);

    if (!error) {
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, is_available: nextVal } : m))
      );
      setNotice(`"${item.name}" ${nextVal ? 'satışa açıldı' : 'stokta yok olarak işaretlendi'}.`);
    }
  };

  const handleQuickPriceUpdate = async (item: MenuItemRow, nextPriceStr: string) => {
    const nextPrice = Number(nextPriceStr);
    if (isNaN(nextPrice) || nextPrice <= 0 || nextPrice === Number(item.price)) return;

    const { error } = await supabase
      .from('menu_items')
      .update({ price: nextPrice })
      .eq('id', item.id);

    if (!error) {
      setMenuItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, price: nextPrice } : m))
      );
      setNotice(`"${item.name}" fiyatı ${nextPrice.toLocaleString('tr-TR')} ₺ olarak güncellendi.`);
    }
  };

  const activeOrdersCount = orders.filter((o) => o.status !== 'delivered').length;

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      {/* Üst Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-bold text-lg">Restaurant OS — İşletme & Mutfak Paneli</h1>
            <p className="text-xs text-stone-500">
              Aktif Sipariş: <strong>{activeOrdersCount}</strong> • Açık Garson Çağrısı:{' '}
              <strong>{calls.length}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('orders')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition ${
                activeTab === 'orders'
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              Siparişler & Çağrılar
            </button>
            <button
              onClick={() => setActiveTab('menu')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition ${
                activeTab === 'menu'
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <Utensils className="w-4 h-4" />
              Menü Yönetimi
            </button>
            <button
              onClick={loadAllData}
              className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 transition"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-sm flex items-center justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="text-xs underline ml-4">
              Kapat
            </button>
          </div>
        )}

        {/* Aktif Garson Çağrıları */}
        {calls.length > 0 && (
          <section className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
            <h2 className="font-bold text-amber-950 flex items-center gap-2 text-sm">
              <Bell className="w-4 h-4 text-amber-700 animate-bounce" />
              Bekleyen Garson Çağrıları ({calls.length})
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {calls.map((call) => (
                <div
                  key={call.id}
                  className="bg-white border border-amber-200 rounded-xl px-4 py-2.5 flex items-center gap-3 shadow-sm"
                >
                  <div>
                    <span className="font-bold text-sm">Masa {call.table_number}</span>
                    <span className="block text-[11px] text-stone-500">
                      {new Date(call.created_at).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <button
                    onClick={() => handleResolveCall(call.id)}
                    className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    İlgilenildi
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'orders' ? (
          /* SİPARİŞLER SEKMESİ */
          <section className="space-y-4">
            <h2 className="font-bold text-base">Gelen Siparişler</h2>
            {loading && orders.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-sm text-stone-500">
                Siparişler yükleniyor...
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-sm text-stone-500 border border-stone-200">
                Henüz kayıtlı sipariş yok. `/masa/1` üzerinden test siparişi gönderebilirsin.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
                        <div>
                          <span className="font-bold text-base">Masa {order.table_number}</span>
                          <span className="block text-xs text-stone-400">
                            {new Date(order.created_at).toLocaleTimeString('tr-TR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${statusBadgeClass(
                            order.status
                          )}`}
                        >
                          {statusLabel(order.status)}
                        </span>
                      </div>

                      <ul className="space-y-2 text-sm">
                        {(Array.isArray(order.items) ? order.items : []).map((it, idx) => (
                          <li key={idx} className="border-b border-stone-50 pb-1.5 last:border-b-0">
                            <div className="flex justify-between font-medium">
                              <span>
                                {it.quantity}x {it.name}
                              </span>
                              <span>
                                {(Number(it.price) * Number(it.quantity)).toLocaleString('tr-TR')} ₺
                              </span>
                            </div>
                            {it.note && (
                              <p className="text-xs text-amber-700 mt-0.5">Not: {it.note}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-stone-100">
                      <div className="flex items-center justify-between font-bold text-sm">
                        <span>Toplam</span>
                        <span>{Number(order.total_price).toLocaleString('tr-TR')} ₺</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {ORDER_STATUSES.map((st) => (
                          <button
                            key={st}
                            onClick={() => handleUpdateOrderStatus(order.id, st)}
                            className={`flex items-center justify-center gap-1 text-xs font-medium py-1.5 px-2 rounded-lg border transition ${
                              order.status === st
                                ? 'bg-stone-900 text-white border-stone-900'
                                : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                            }`}
                          >
                            {st === 'pending' && <Clock className="w-3 h-3" />}
                            {st === 'preparing' && <ChefHat className="w-3 h-3" />}
                            {st === 'ready' && <CheckCircle2 className="w-3 h-3" />}
                            {st === 'delivered' && <Check className="w-3 h-3" />}
                            {statusLabel(st)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          /* MENÜ YÖNETİMİ SEKMESİ */
          <section className="space-y-6">
            <form
              onSubmit={handleAddMenuItem}
              className="bg-white border border-stone-200 rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Ürün Adı</label>
                <input
                  type="text"
                  required
                  placeholder="Örn: Adana Kebap"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full border border-stone-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Kategori</label>
                <input
                  type="text"
                  placeholder="Ana Yemek / İçecek"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full border border-stone-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Fiyat (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="250"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full border border-stone-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Açıklama</label>
                <input
                  type="text"
                  placeholder="Kısa açıklama"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full border border-stone-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={addingItem}
                className="flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold py-2 px-4 rounded-xl text-sm transition disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {addingItem ? 'Ekleniyor...' : 'Ürün Ekle'}
              </button>
            </form>

            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="divide-y divide-stone-100">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{item.name}</span>
                        {item.category && (
                          <span className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-full">
                            {item.category}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-xs text-stone-500 mt-0.5">{item.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={item.price}
                          onBlur={(e) => handleQuickPriceUpdate(item, e.target.value)}
                          className="w-24 border border-stone-200 rounded-lg px-2.5 py-1 text-sm font-semibold text-right"
                          aria-label={`${item.name} fiyatı`}
                        />
                        <span className="text-xs text-stone-500">₺</span>
                      </div>

                      <button
                        onClick={() => handleToggleAvailability(item)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                          item.is_available
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                        }`}
                      >
                        {item.is_available ? 'Satışta' : 'Stokta Yok'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
