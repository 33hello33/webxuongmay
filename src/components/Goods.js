import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { Plus, ArrowDownLeft, ArrowUpRight, History, X, Search, Calendar, Package } from 'lucide-react';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { createPortal } from 'react-dom';
import { uploadImage } from '../lib/uploadHelper';

const STATUS_LIST = [
  { id: 'tiếp nhận', label: 'Tiếp nhận', color: '#64748b', bg: '#f1f5f9' },
  { id: 'soạn hàng', label: 'Soạn hàng', color: '#0ea5e9', bg: '#f0f9ff' },
  { id: 'cắt vải', label: 'Cắt vải', color: '#6366f1', bg: '#e0e7ff' },
  { id: 'lên chuyền', label: 'Lên chuyền', color: '#8b5cf6', bg: '#f5f3ff' },
  { id: 'kiểm hàng', label: 'Kiểm hàng', color: '#f59e0b', bg: '#fffbeb' },
  { id: 'hoàn thành', label: 'Hoàn thành', color: '#10b981', bg: '#ecfdf5' },
  { id: 'đã gửi', label: 'Đã gửi', color: '#d946ef', bg: '#fdf4ff' }
];

function Goods() {
  const sessionData = localStorage.getItem('app_session');
  const currentUser = sessionData ? JSON.parse(sessionData).user : null;
  const isEmployee = currentUser?.role?.toLowerCase() === 'nhân viên';

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [view, setView] = useState('list'); // 'list' or 'history'
  const [showModal, setShowModal] = useState(null); // 'add_product', 'import', 'export'
  const [showHistory, setShowHistory] = useState(false);
  const [productHistory, setProductHistory] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [loading, setLoading] = useState(false);
  const [shippingLookupLoading, setShippingLookupLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterBuyer, setFilterBuyer] = useState('');
  const [sortBy, setSortBy] = useState('id');
  const [sortOrder, setSortOrder] = useState('desc');
  const [displayLimit, setDisplayLimit] = useState(15);
  const [loadingMore, setLoadingMore] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    min_quantity: 5,
    tags: '',
    image_url: '',
    quantity: '',
    buyer: localStorage.getItem('lastBuyer_goods') || '',
    recorder: 'của mình',
    is_low_stock: false
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [shippingList, setShippingList] = useState([]);
  const [selectedShippingId, setSelectedShippingId] = useState(null);
  const [shippingLoading, setShippingLoading] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchCustomers();
    fetchTransactions();
  }, []);

  useEffect(() => {
    if (showModal !== 'export') {
      setSelectedShippingId(null);
      setShippingList([]);
      return;
    }

    const fetchShippingList = async () => {
      setShippingLoading(true);
      const { data } = await supabase
        .from('transactions')
        .select('*, customers(name)')
        .eq('type', 'shipping')
        .order('edit', { ascending: false, nullsFirst: false })
        .order('date', { ascending: false });
      if (data) {
        setShippingList(data.filter(shipping => shipping.status !== 'đã gửi'));
      }
      setShippingLoading(false);
    };

    fetchShippingList();
  }, [showModal]);

  const handleToggleShippingSelect = (id) => {
    setSelectedShippingId(prev => (prev === id ? null : id));
  };

  const fetchProducts = async () => {
    const { data } = await supabase.from('products').select('*').order('id', { ascending: false });
    if (data) setProducts(data);
  };

  const fetchCustomers = async () => {
    const { data } = await supabase.from('customers').select('*').order('name');
    if (data) setCustomers(data);
  };

  const fetchTransactions = async () => {
    const { data } = await supabase
      .from('transactions')
      .select('*, products(name), customers(name)')
      .order('date', { ascending: false });
    if (data) setTransactions(data);
  };

  const fetchProductHistory = async (productId) => {
    const { data } = await supabase
      .from('transactions')
      .select('*, products(name), customers(name)')
      .eq('product_id', productId)
      .order('date', { ascending: false });
    if (data) setProductHistory(data);
  };

  const handleShowHistory = (product) => {
    setSelectedProduct(product);
    fetchProductHistory(product.id);
    setShowHistory(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleEdit = (product) => {
    setSelectedProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      min_quantity: product.min_quantity,
      tags: (product.tags || []).join(', '),
      image_url: product.image_url || '',
      quantity: product.quantity || '',
      buyer: product.buyer || '',
      is_low_stock: product.is_low_stock || false
    });
    setImagePreview(product.image_url || null);
    setShowModal('edit_product');
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setLoading(true);
    let finalImageUrl = formData.image_url;
    if (imageFile) {
      const uploadedUrl = await uploadImage(imageFile);
      if (uploadedUrl) finalImageUrl = uploadedUrl;
    }
    const tagsArray = formData.tags.split(',').map(t => t.trim()).filter(t => t);
    const productData = {
      name: formData.name,
      description: formData.description,
      tags: tagsArray,
      image_url: finalImageUrl,
      buyer: formData.buyer,
      is_low_stock: formData.is_low_stock,
      quantity: formData.quantity
    };

    if (showModal === 'add_product') {
      localStorage.setItem('lastBuyer_goods', formData.buyer || '');
      const { error } = await supabase.from('products').insert([productData]);
      if (!error) {
        setShowModal(null);
        fetchProducts();
        resetForm();
      }
    } else if (showModal === 'edit_product') {
      const { error } = await supabase.from('products').update(productData).eq('id', selectedProduct?.id);
      if (!error) {
        setShowModal(null);
        fetchProducts();
        resetForm();
      }
    }
    setLoading(false);
  };

  const handleToggleLowStock = async (product) => {
    const newStatus = !product.is_low_stock;
    setLoading(true);
    const { error } = await supabase.from('products').update({ is_low_stock: newStatus }).eq('id', product.id);
    if (!error) fetchProducts();
    setLoading(false);
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const smartUpdateQuantity = (current, delta, isAdd) => {
    const parse = (str) => {
      const list = [];
      const map = {};
      const regex = /(\d+(?:\.\d+)?)\s*(\D+?)(?=\s*\d|$)/g;
      let match;
      while ((match = regex.exec(str)) !== null) {
        const val = parseFloat(match[1]);
        const unit = match[2].trim().toLowerCase();
        if (!unit) continue;
        if (map[unit] === undefined) {
          list.push(unit);
          map[unit] = val;
        } else {
          map[unit] += val;
        }
      }
      return { list, map };
    };
    const curr = parse(current || "");
    const dlt = parse(delta || "");
    if (dlt.list.length === 0) return current;
    dlt.list.forEach(unit => {
      if (curr.map[unit] === undefined) {
        curr.list.push(unit);
        curr.map[unit] = isAdd ? dlt.map[unit] : -dlt.map[unit];
      } else {
        curr.map[unit] += isAdd ? dlt.map[unit] : -dlt.map[unit];
      }
    });
    return curr.list
      .map(unit => {
        const v = curr.map[unit];
        const displayVal = Number.isInteger(v) ? v : v.toFixed(2).replace(/\.?0+$/, "");
        return `${displayVal} ${unit}`;
      })
      .join(' ');
  };

  const handleTransaction = async (e) => {
    e.preventDefault();
    setLoading(true);
    const type = showModal; // 'import' or 'export'
    const qtyText = formData.quantity;
    const prevQty = selectedProduct?.quantity || "";
    const newQty = smartUpdateQuantity(prevQty, qtyText, type === 'import');
    const selectedShipping = selectedShippingId ? shippingList.find(s => s.id === selectedShippingId) : null;
    const referenceNote = type === 'export' && selectedShipping
      ? ` | Hàng gửi #${selectedShipping.id} - ${selectedShipping.product_name || '—'} - ${selectedShipping.quantity || '—'} - ${selectedShipping.customers?.name || '—'}`
      : '';
    const finalNotes = `${formData.recorder}${referenceNote}`;

    const { error: txError } = await supabase.from('transactions').insert([{
      product_id: selectedProduct?.id,
      type,
      quantity: qtyText,
      prev_quantity: prevQty,
      new_quantity: newQty,
      date: new Date().toISOString(),
      notes: finalNotes
    }]);

    if (!txError && selectedProduct) {
      await supabase.from('products').update({ quantity: newQty }).eq('id', selectedProduct.id);
      setShowModal(null);
      fetchProducts();
      fetchTransactions();
      resetForm();
    } else if (txError) {
      alert("Lỗi: " + txError.message);
    }
    setLoading(false);
  };

  const lastModifiedMap = React.useMemo(() => {
    const map = {};
    transactions.forEach(tx => {
      if (tx.product_id && !map[tx.product_id]) {
        map[tx.product_id] = tx.date;
      }
    });
    return map;
  }, [transactions]);

  const getFilteredProducts = () => {
    let result = products;
    if (filterDate) result = result.filter(p => p.created_at && format(new Date(p.created_at), 'yyyy-MM-dd') === filterDate);
    if (filterBuyer) result = result.filter(p => p.buyer?.toLowerCase().trim() === filterBuyer);
    if (searchQuery.trim()) {
      const searchTerms = searchQuery.toLowerCase().split(/[\s,]+/).filter(Boolean);
      const includeTerms = searchTerms.filter(term => !term.startsWith('-') || term.length === 1);
      const excludeTerms = searchTerms.filter(term => term.startsWith('-') && term.length > 1).map(term => term.slice(1));
      result = result.filter(product => {
        const productTags = (product.tags || []).map(t => t.toLowerCase());
        const description = (product.description || '').toLowerCase();
        const name = (product.name || '').toLowerCase();
        const dateStr = product.created_at ? format(new Date(product.created_at), 'dd/MM/yyyy') : '';
        const lastDateStr = lastModifiedMap[product.id] ? format(new Date(lastModifiedMap[product.id]), 'dd/MM/yyyy HH:mm') : '';
        const matchesTerm = term =>
          productTags.some(tag => tag.includes(term)) ||
          description.includes(term) ||
          name.includes(term) ||
          dateStr.includes(term) ||
          lastDateStr.includes(term);
        return includeTerms.every(matchesTerm) && !excludeTerms.some(matchesTerm);
      });
    }
    return [...result].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'id') comparison = a.id - b.id;
      else if (sortBy === 'name') comparison = (a.name || '').localeCompare(b.name || '');
      else if (sortBy === 'created_at') comparison = new Date(a.created_at || 0) - new Date(b.created_at || 0);
      else if (sortBy === 'last_modified') {
        const dateA = lastModifiedMap[a.id] ? new Date(lastModifiedMap[a.id]).getTime() : 0;
        const dateB = lastModifiedMap[b.id] ? new Date(lastModifiedMap[b.id]).getTime() : 0;
        comparison = dateA - dateB;
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });
  };

  const filtered = getFilteredProducts();

  const resetForm = () => {
    setFormData({ name: '', description: '', min_quantity: 5, tags: '', image_url: '', quantity: '', buyer: localStorage.getItem('lastBuyer_goods') || '', recorder: 'của mình', is_low_stock: false });
    setSelectedProduct(null);
    setImageFile(null);
    setImagePreview(null);
    setSelectedShippingId(null);
    setShippingList([]);
    setShippingLoading(false);
  };

  const popularTags = React.useMemo(() => {
    const tagCount = {};
    products.forEach(p => {
      if (p.tags && Array.isArray(p.tags)) {
        p.tags.forEach(tag => {
          if (tag) {
            const t = tag.trim();
            tagCount[t] = (tagCount[t] || 0) + 1;
          }
        });
      }
    });
    return Object.entries(tagCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(entry => entry[0]);
  }, [products]);

  const uniqueBuyers = React.useMemo(() => {
    return [...new Set(products.map(p => p.buyer?.toLowerCase().trim()).filter(Boolean))].sort();
  }, [products]);

  return (
    <div className="fade-in">
      <div className="goods-header-mobile" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: '700' }}>Nguyên vật liệu</h1>
        <div className="goods-actions-mobile" style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary" onClick={() => { resetForm(); setShowModal('add_product'); }} style={{ width: '100%' }}>
            <Plus size={18} style={{ marginRight: '8px' }} /> Thêm NVL mới
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div className="card" style={{ display: 'flex', gap: '10px', padding: '0.5rem 1rem', borderRadius: '12px', flex: '1 1 300px' }}>
          <button className={`btn ${view === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('list')} style={{ flex: 1 }}>Sản phẩm</button>
          <button className={`btn ${view === 'history' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('history')} style={{ flex: 1 }}>Lịch sử nhập/xuất</button>
        </div>
      </div>

      {view === 'list' && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
          <div className="search-box card" style={{ flex: '1 1 350px', maxWidth: '500px', padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
            <Search size={20} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Tìm theo tên, tag, mô tả, ngày..."
              style={{ border: 'none', background: 'transparent', padding: '0.5rem 0', width: '100%' }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && <X size={16} onClick={() => setSearchQuery('')} style={{ cursor: 'pointer', color: 'var(--text-muted)' }} />}
          </div>
          
          <div style={{ display: 'flex', gap: '10px', flex: '1 1 400px', maxWidth: '600px' }}>
            <div className="card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '10px', flex: '1.5', margin: 0, height: '45px' }}>
              <select
                value={filterBuyer}
                onChange={e => setFilterBuyer(e.target.value)}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-main)', outline: 'none', cursor: 'pointer', width: '100%', padding: 0 }}
              >
                <option value="">Người mua / Nguồn</option>
                {[...new Set(products.map(p => p.buyer?.toLowerCase().trim()).filter(Boolean))].sort().map(buyer => (
                  <option key={buyer} value={buyer}>{buyer}</option>
                ))}
              </select>
              {filterBuyer && <X size={16} onClick={() => setFilterBuyer('')} style={{ cursor: 'pointer', color: '#ef4444' }} />}
            </div>
            
            <div className="card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '10px', flex: 1, margin: 0, height: '45px', cursor: 'pointer' }}>
              <Calendar size={20} color="var(--text-muted)" />
              <input
                type="date"
                value={filterDate}
                onChange={e => setFilterDate(e.target.value)}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-main)', outline: 'none', width: '100%', height: '100%', padding: 0, cursor: 'pointer' }}
              />
              {filterDate && <X size={16} onClick={() => setFilterDate('')} style={{ cursor: 'pointer', color: '#ef4444' }} />}
            </div>
          </div>
        </div>
      )}

      {view === 'list' ? (
        <div className="card" style={{ padding: '0', overflowX: 'auto' }}>
          {/* Desktop Table View */}
          <table className="desktop-only" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ background: '#f8fafc', borderBottom: '1px solid var(--border)' }}>
              <tr>
                <th 
                  onClick={() => handleSort('id')}
                  style={{ textAlign: 'left', padding: '1rem', color: sortBy === 'id' ? 'var(--primary)' : 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none' }}
                >
                  ID {sortBy === 'id' && (sortOrder === 'desc' ? '↓' : '↑')}
                </th>
                <th 
                  onClick={() => handleSort('created_at')}
                  style={{ textAlign: 'left', padding: '1rem', color: sortBy === 'created_at' ? 'var(--primary)' : 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none' }}
                >
                  Ngày nhập {sortBy === 'created_at' && (sortOrder === 'desc' ? '↓' : '↑')}
                </th>
                <th 
                  onClick={() => handleSort('last_modified')}
                  style={{ textAlign: 'left', padding: '1rem', color: sortBy === 'last_modified' ? 'var(--primary)' : 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none' }}
                >
                  Ngày sửa gần nhất {sortBy === 'last_modified' && (sortOrder === 'desc' ? '↓' : '↑')}
                </th>
                <th 
                  onClick={() => handleSort('name')}
                  style={{ textAlign: 'left', padding: '1rem', color: sortBy === 'name' ? 'var(--primary)' : 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', cursor: 'pointer', userSelect: 'none' }}
                >
                  Sản phẩm {sortBy === 'name' && (sortOrder === 'desc' ? '↓' : '↑')}
                </th>
                <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Phân loại (Tags)</th>
                <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Tình trạng</th>
                <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Số lượng</th>
                <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Người mua</th>
                <th style={{ textAlign: 'right', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, displayLimit).map(p => (
                <tr key={p.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }}>
                  <td style={{ padding: '1rem', fontSize: '0.875rem', fontWeight: '700', color: 'var(--primary)' }}>#{p.id}</td>
                  <td style={{ padding: '1rem', fontSize: '0.875rem' }}>
                    {p.created_at ? format(new Date(p.created_at), 'dd/MM/yyyy') : '—'}
                  </td>
                  <td style={{ padding: '1rem', fontSize: '0.875rem' }}>
                    {lastModifiedMap[p.id] ? format(new Date(lastModifiedMap[p.id]), 'dd/MM/yyyy HH:mm') : '—'}
                  </td>
                  <td style={{ padding: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '150px', height: '150px', background: '#f1f5f9', borderRadius: '16px', overflow: 'hidden', flexShrink: 0 }}>
                        {p.image_url && <img src={p.image_url} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                      </div>
                      <div>
                        <div style={{ fontWeight: '600' }}>{p.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.description || 'Không có mô tả'}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '1rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {(p.tags || []).map(t => <span key={t} className="badge badge-info" style={{ fontSize: '0.6rem' }}>{t}</span>)}
                    </div>
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'center' }}>
                    {p.is_low_stock ?
                      <span className="badge" style={{ background: '#fef2f2', color: '#ef4444', border: '1px solid #fee2e2' }}>Sắp hết</span> :
                      <span className="badge" style={{ background: '#f0fdf4', color: '#22c55e', border: '1px solid #dcfce7' }}>Sẵn hàng</span>
                    }
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'center' }}>
                    <span style={{ fontWeight: '700', color: p.is_low_stock ? '#ef4444' : 'var(--text-main)' }}>{p.quantity}</span>
                  </td>
                  <td style={{ padding: '1rem', color: 'var(--text-muted)' }}>{p.buyer || '—'}</td>
                  <td style={{ padding: '1rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button className="btn" style={{ padding: '6px 10px', background: '#ecfdf5', color: '#059669', fontSize: '0.75rem' }} onClick={() => { setSelectedProduct(p); setShowModal('import'); }}>Nhập</button>
                      <button className="btn" style={{ padding: '6px 10px', background: '#fff1f2', color: '#e11d48', fontSize: '0.75rem' }} onClick={() => { setSelectedProduct(p); setShowModal('export'); }}>Xuất</button>
                      {!isEmployee && (
                        <button className="btn" style={{ padding: '6px', background: '#f8fafc', border: '1px solid var(--border)' }} onClick={() => handleEdit(p)} title="Sửa">Sửa</button>
                      )}
                      <button className="btn" style={{ padding: '6px', background: '#f1f5f9', border: '1px solid var(--border)' }} onClick={() => handleShowHistory(p)} title="Lịch sử"><History size={16} /></button>
                      <button className="btn" style={{ padding: '6px 10px', background: p.is_low_stock ? '#fee2e2' : '#fffbeb', color: p.is_low_stock ? '#ef4444' : '#92400e', fontSize: '0.75rem' }} onClick={() => handleToggleLowStock(p)}>{p.is_low_stock ? 'Đã nhập' : 'Báo hết'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile Card List View */}
          <div className="mobile-only">
            {filtered.slice(0, displayLimit).map(p => (
              <div key={p.id} className="mobile-table-card">
                <div style={{ display: 'flex', gap: '12px' }}>
                  <div style={{ width: '150px', height: '150px', background: '#f1f5f9', borderRadius: '16px', overflow: 'hidden', flexShrink: 0 }}>
                    {p.image_url && <img src={p.image_url} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '700', fontSize: '1rem' }}>#{p.id} - {p.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Ngày nhập: {p.created_at ? format(new Date(p.created_at), 'dd/MM/yyyy') : '—'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Sửa gần nhất: {lastModifiedMap[p.id] ? format(new Date(lastModifiedMap[p.id]), 'dd/MM/yyyy HH:mm') : '—'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>{p.description || 'Không có mô tả'}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {(p.tags || []).map(t => <span key={t} className="badge badge-info" style={{ fontSize: '0.6rem' }}>{t}</span>)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '8px', borderRadius: '8px' }}>
                  <div style={{ fontSize: '0.875rem' }}>
                    Tình trạng: {p.is_low_stock ? <span style={{ color: '#ef4444', fontWeight: '700' }}>Sắp hết</span> : <span style={{ color: '#22c55e', fontWeight: '700' }}>Sẵn hàng</span>}
                    <div style={{ marginTop: '4px' }}>
                      Số lượng: <span style={{ fontWeight: '700', color: p.is_low_stock ? '#ef4444' : 'var(--text-main)' }}>{p.quantity}</span>
                    </div>
                  </div>
                  {p.buyer && <div style={{ fontSize: '0.875rem', color: 'var(--primary)', fontWeight: '500' }}>Mua bởi: {p.buyer}</div>}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button className="btn" style={{ flex: 1, padding: '8px', background: '#ecfdf5', color: '#059669', fontSize: '0.75rem' }} onClick={() => { setSelectedProduct(p); setShowModal('import'); }}>Nhập</button>
                  <button className="btn" style={{ flex: 1, padding: '8px', background: '#fff1f2', color: '#e11d48', fontSize: '0.75rem' }} onClick={() => { setSelectedProduct(p); setShowModal('export'); }}>Xuất</button>
                  {!isEmployee && (
                    <button className="btn" style={{ flex: 1, padding: '8px', background: '#f1f5f9', color: 'var(--text-main)', fontSize: '0.75rem' }} onClick={() => handleEdit(p)}>Sửa</button>
                  )}
                  <button className="btn" style={{ flex: 1, padding: '8px', background: '#f1f5f9', color: 'var(--text-main)', fontSize: '0.75rem' }} onClick={() => handleShowHistory(p)}>Lịch sử</button>
                  <button className="btn" style={{ flex: 1, padding: '8px', background: p.is_low_stock ? '#fee2e2' : '#fffbeb', color: p.is_low_stock ? '#ef4444' : '#92400e', fontSize: '0.75rem' }} onClick={() => handleToggleLowStock(p)}>{p.is_low_stock ? 'Đã nhập' : 'Hết'}</button>
                </div>
              </div>
            ))}
          </div>

          {filtered.length > displayLimit && (
            <div 
              style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}
              ref={(el) => {
                if (!el) return;
                const observer = new IntersectionObserver((entries) => {
                  if (entries[0].isIntersecting && !loadingMore) {
                    setLoadingMore(true);
                    setTimeout(() => {
                      setDisplayLimit(prev => prev + 15);
                      setLoadingMore(false);
                    }, 200);
                  }
                }, { threshold: 0.1 });
                observer.observe(el);
              }}
            >
              {loadingMore ? 'Đang tải thêm...' : 'Cuộn xuống để xem thêm...'}
            </div>
          )}
        </div>
      ) : (
        <div className="card" style={{ padding: '0', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '600px' }}>
            <thead style={{ background: '#f8fafc', borderBottom: '1px solid var(--border)' }}>
              <tr>
                <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Thời gian</th>
                <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Hàng hóa</th>
                <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Loại</th>
                <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Số lượng</th>
                <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Trước → Sau</th>
                <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Người mua</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map(t => (
                <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '1rem', fontSize: '0.875rem' }}>{format(new Date(t.date), 'dd/MM/yyyy HH:mm', { locale: vi })}</td>
                  <td style={{ padding: '1rem', fontWeight: '500' }}>{t.products?.name}</td>
                  <td style={{ padding: '1rem', textAlign: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: t.type === 'import' ? '#059669' : '#e11d48' }}>
                      {t.type === 'import' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                      <span style={{ fontWeight: '600' }}>{t.type === 'import' ? 'NHẬP' : 'XUẤT'}</span>
                    </div>
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'center', fontWeight: '700' }}>{t.quantity}</td>
                  <td style={{ padding: '1rem', textAlign: 'center', fontSize: '0.875rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t.prev_quantity || '—'}</span>
                    <span style={{ margin: '0 8px', color: 'var(--primary)' }}>→</span>
                    <span style={{ fontWeight: '600' }}>{t.new_quantity || '—'}</span>
                  </td>
                  <td style={{ padding: '1rem', color: 'var(--text-muted)' }}>{t.customers?.name}{t.notes && t.customers?.name ? ` (${t.notes})` : t.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && createPortal(
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: showModal === 'export' ? '650px' : undefined }} onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowModal(null)}><X size={20} /></button>
            <h2 style={{ marginBottom: '1.5rem' }}>
              {showModal === 'add_product' ? 'Thêm NVL mới' : showModal === 'edit_product' ? 'Sửa thông tin hàng hóa' : showModal === 'import' ? `Nhập hàng: ${selectedProduct?.name}` : `Xuất hàng: ${selectedProduct?.name}`}
            </h2>

            <form onSubmit={['add_product', 'edit_product'].includes(showModal) ? handleSaveProduct : handleTransaction}>
              {['add_product', 'edit_product'].includes(showModal) ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) 2.5fr', gap: '1.5rem' }}>
                    <div>
                      <label>Ảnh sản phẩm</label>
                      <div
                        onClick={() => document.getElementById('image-upload').click()}
                        style={{ width: '100%', aspectRatio: '1/1', border: '2px dashed var(--border)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: '#f8fafc', overflow: 'hidden' }}
                      >
                        {imagePreview ? <img src={imagePreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ textAlign: 'center' }}><Plus size={24} color="var(--text-muted)" /><div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Chọn ảnh</div></div>}
                      </div>
                      <input id="image-upload" type="file" accept="image/*" onChange={handleFileChange} style={{ display: 'none' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div><label>Tên hàng hóa</label><input required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
                      <div>
                        <label>{showModal === 'add_product' ? 'Tồn ban đầu' : 'Số lượng hiện tại'}</label>
                        <input type="text" placeholder="VD: 10 cuộn..." value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                          <input type="checkbox" id="is_low_stock" style={{ width: '16px', height: '16px', cursor: 'pointer', margin: 0 }} checked={formData.is_low_stock} onChange={e => setFormData({ ...formData, is_low_stock: e.target.checked })} />
                          <label htmlFor="is_low_stock" style={{ margin: 0, fontSize: '0.8125rem', fontWeight: '500', cursor: 'pointer' }}>Đánh dấu là sắp hết hàng</label>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <label style={{ margin: 0, whiteSpace: 'nowrap', flexShrink: 0 }}>Người mua:</label>
                        <select
                          value={formData.buyer}
                          onChange={e => setFormData({ ...formData, buyer: e.target.value })}
                          style={{ padding: '4px 8px', flex: 1, border: '1px solid var(--border)', borderRadius: '4px' }}
                        >
                          <option value="">Chọn người mua...</option>
                          {customers.map(c => (
                            <option key={c.id || c.name} value={c.name}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label>Tags (cách nhau bởi dấu phẩy)</label>
                    <input placeholder="Vải, Cotton, Mùa hè..." value={formData.tags} onChange={e => setFormData({ ...formData, tags: e.target.value })} />
                    {popularTags.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {popularTags.map(tag => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              const currentTags = formData.tags.split(',').map(t => t.trim()).filter(Boolean);
                              if (!currentTags.includes(tag)) {
                                setFormData({
                                  ...formData,
                                  tags: currentTags.length > 0 ? `${currentTags.join(', ')}, ${tag}` : tag
                                });
                              }
                            }}
                            style={{
                              padding: '2px 8px',
                              fontSize: '0.7rem',
                              borderRadius: '12px',
                              border: '1px solid var(--border)',
                              background: '#f8fafc',
                              color: 'var(--text-muted)',
                              cursor: 'pointer'
                            }}
                          >
                            + {tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div><label>Mô tả chi tiết</label><textarea value={formData.description} rows="2" onChange={e => setFormData({ ...formData, description: e.target.value })} style={{ height: '60px' }} /></div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div><label style={{ display: 'block', marginBottom: '4px', fontSize: '0.875rem', fontWeight: '500' }}>Số lượng {showModal === 'import' ? 'nhập' : 'xuất'} (Text)</label><input type="text" placeholder="VD: 2 cuộn..." required value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} /></div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.875rem', fontWeight: '500' }}>Người {showModal === 'import' ? 'nhập' : 'xuất'}</label>
                    <input type="text" value={formData.recorder} onChange={e => setFormData({ ...formData, recorder: e.target.value })} placeholder="Chọn hoặc nhập tên..." />
                    <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                      {['của mình', 'bà tám'].map(name => <button key={name} type="button" onClick={() => setFormData({ ...formData, recorder: name })} style={{ padding: '4px 12px', fontSize: '0.75rem', borderRadius: '20px', border: '1px solid var(--border)', background: formData.recorder === name ? 'var(--primary)' : 'white', color: formData.recorder === name ? 'white' : 'var(--text-main)', cursor: 'pointer' }}>{name}</button>)}
                    </div>
                  </div>
                  {showModal === 'export' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={{ fontSize: '0.875rem', fontWeight: '600' }}>
                          Chọn hàng gửi liên kết (tùy chọn)
                        </label>
                        {selectedShippingId && (
                          <button
                            type="button"
                            onClick={() => setSelectedShippingId(null)}
                            style={{ fontSize: '0.75rem', color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Bỏ chọn
                          </button>
                        )}
                      </div>

                      {shippingLoading ? (
                        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>Đang tải danh sách hàng đang xử lý...</div>
                      ) : shippingList.length === 0 ? (
                        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>Không có hàng gửi nào đang xử lý.</div>
                      ) : (
                        <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                            <thead style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 1, borderBottom: '1px solid var(--border)' }}>
                              <tr>
                                <th style={{ padding: '6px 10px', textAlign: 'center', width: '40px' }}>Chọn</th>
                                <th style={{ padding: '6px 10px', textAlign: 'left', width: '50px' }}>ID</th>
                                <th style={{ padding: '6px 10px', textAlign: 'left' }}>Tên hàng</th>
                                <th style={{ padding: '6px 10px', textAlign: 'left' }}>Khách hàng</th>
                                <th style={{ padding: '6px 10px', textAlign: 'center' }}>Trạng thái</th>
                                <th style={{ padding: '6px 10px', textAlign: 'center' }}>SL gửi</th>
                                <th style={{ padding: '6px 10px', textAlign: 'center' }}>Ngày gửi</th>
                              </tr>
                            </thead>
                            <tbody>
                              {shippingList.map(item => {
                                const isSelected = selectedShippingId === item.id;
                                const st = STATUS_LIST.find(s => s.id === item.status) || STATUS_LIST[0];
                                return (
                                  <tr
                                    key={item.id}
                                    onClick={() => handleToggleShippingSelect(item.id)}
                                    style={{
                                      borderBottom: '1px solid var(--border)',
                                      cursor: 'pointer',
                                      background: isSelected ? '#eff6ff' : 'transparent',
                                      transition: 'background 0.15s'
                                    }}
                                  >
                                    <td style={{ padding: '6px 10px', textAlign: 'center' }}>
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => handleToggleShippingSelect(item.id)}
                                        onClick={e => e.stopPropagation()}
                                        style={{ cursor: 'pointer' }}
                                      />
                                    </td>
                                    <td style={{ padding: '6px 10px', fontWeight: '700', color: 'var(--primary)' }}>#{item.id}</td>
                                    <td style={{ padding: '6px 10px', fontWeight: '500' }}>{item.product_name || '—'}</td>
                                    <td style={{ padding: '6px 10px', color: 'var(--text-muted)' }}>{item.customers?.name || '—'}</td>
                                    <td style={{ padding: '6px 10px', textAlign: 'center' }}>
                                      <span style={{
                                        fontSize: '0.7rem',
                                        fontWeight: '700',
                                        padding: '2px 8px',
                                        borderRadius: '12px',
                                        background: st.bg,
                                        color: st.color,
                                        border: `1px solid ${st.color}40`,
                                        whiteSpace: 'nowrap'
                                      }}>
                                        {st.label}
                                      </span>
                                    </td>
                                    <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: '600' }}>{item.quantity || '—'}</td>
                                    <td style={{ padding: '6px 10px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                      {item.date ? format(new Date(item.date), 'dd/MM/yyyy') : '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div style={{ marginTop: '2rem', display: 'flex', gap: '10px' }}>
                <button type="button" className="btn" style={{ flex: 1, background: '#f1f5f9' }} onClick={() => setShowModal(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={loading || shippingLookupLoading}>{loading ? 'Đang xử lý...' : 'Xác nhận'}</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showHistory && createPortal(
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '800px' }} onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowHistory(false)}><X size={20} /></button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.5rem' }}>
              <div style={{ background: '#eff6ff', padding: '10px', borderRadius: '10px' }}><History color="var(--primary)" size={24} /></div>
              <div><h2 style={{ fontSize: '1.25rem' }}>Ghi chú nhập xuất: {selectedProduct?.name}</h2><p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Mã hàng: #{selectedProduct?.id}</p></div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ background: '#f8fafc', borderBottom: '1px solid var(--border)' }}>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Thời gian</th>
                    <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Loại</th>
                    <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Thay đổi</th>
                    <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Trước → Sau</th>
                    <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>Ghi chú / Khách</th>
                  </tr>
                </thead>
                <tbody>
                  {productHistory.map(t => (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '1rem', fontSize: '0.875rem' }}>{format(new Date(t.date), 'dd/MM/yyyy HH:mm', { locale: vi })}</td>
                      <td style={{ padding: '1rem', textAlign: 'center' }}><span style={{ fontSize: '0.75rem', fontWeight: '700', padding: '4px 8px', borderRadius: '4px', background: t.type === 'import' ? '#ecfdf5' : '#fff1f2', color: t.type === 'import' ? '#059669' : '#e11d48' }}>{t.type === 'import' ? 'NHẬP' : 'XUẤT'}</span></td>
                      <td style={{ padding: '1rem', textAlign: 'center', fontWeight: '700' }}>{t.quantity}</td>
                      <td style={{ padding: '1rem', textAlign: 'center', fontSize: '0.875rem' }}><div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{t.prev_quantity || '—'}</div><div style={{ margin: '2px 0', lineHeight: 1, color: 'var(--primary)' }}>↓</div><div style={{ fontWeight: '600', color: 'var(--text-main)' }}>{t.new_quantity || '—'}</div></td>
                      <td style={{ padding: '1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t.customers?.name}{t.notes && t.customers?.name ? ` (${t.notes})` : t.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: '2rem', textAlign: 'right' }}><button className="btn" style={{ background: '#f1f5f9' }} onClick={() => setShowHistory(false)}>Đóng</button></div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default Goods;
