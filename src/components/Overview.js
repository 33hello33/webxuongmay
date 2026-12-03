import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { AlertTriangle, CheckCircle, ChevronDown, ChevronUp, Camera, Package, Plus, Tag, Truck, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { uploadImage } from '../lib/uploadHelper';
import {
  calculateSentShippingTotal,
  formatQuantityTotal,
  getStartOfMonthDateValue,
  getTodayDateValue
} from '../utils/shippingStats';
const STATUS_LIST = [
  { id: 'tiếp nhận', label: 'Tiếp nhận', color: '#64748b', bg: '#f1f5f9' },
  { id: 'soạn hàng', label: 'Soạn hàng', color: '#0ea5e9', bg: '#f0f9ff' },
  { id: 'cắt vải', label: 'Cắt vải', color: '#6366f1', bg: '#e0e7ff' },
  { id: 'lên chuyền', label: 'Lên chuyền', color: '#8b5cf6', bg: '#f5f3ff' },
  { id: 'kiểm hàng', label: 'Kiểm hàng', color: '#f59e0b', bg: '#fffbeb' },
  { id: 'hoàn thành', label: 'Hoàn thành', color: '#10b981', bg: '#ecfdf5' },
  { id: 'đã gửi', label: 'Đã gửi', color: '#d946ef', bg: '#fdf4ff' }
];

const toLocalDbTimestamp = () => {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now - offsetMs).toISOString().slice(0, 19);
};

function Overview() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [shippingCount, setShippingCount] = useState(0);
  const [sentShippingTotal, setSentShippingTotal] = useState(0);
  const [activeShippings, setActiveShippings] = useState([]);
  const [shippingCustomerFilter, setShippingCustomerFilter] = useState('');
  const [shippingStatusFilter, setShippingStatusFilter] = useState('');
  const [isLowStockExpanded, setIsLowStockExpanded] = useState(false);

  const [showModal, setShowModal] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [formData, setFormData] = useState({ quantity: '', recorder: 'của mình' });
  const [isProcessing, setIsProcessing] = useState(false);
  const [showShippingModal, setShowShippingModal] = useState(false);
  const [isShippingSaving, setIsShippingSaving] = useState(false);
  const [shippingForm, setShippingForm] = useState({ product_name: '', quantity: '', buyer_id: '', notes: '', image_url: '' });
  const [materialRows, setMaterialRows] = useState([{ product_id: '', qty: '' }]);
  const [materialSearch, setMaterialSearch] = useState('');
  const [shippingImageFile, setShippingImageFile] = useState(null);
  const [shippingImagePreview, setShippingImagePreview] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [
      { data: productData },
      { data: customerData },
      { data: shippingData }
    ] = await Promise.all([
      supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('customers')
        .select('*')
        .order('name'),
      supabase
        .from('transactions')
        .select('*, customers(name)')
        .eq('type', 'shipping')
        .order('edit', { ascending: false, nullsFirst: false })
        .order('date', { ascending: false })
    ]);

    if (productData) {
      setProducts(productData);
      setLowStock(productData.filter(p => p.is_low_stock));
    }

    if (customerData) {
      setCustomers(customerData);
    }

    if (shippingData) {
      const activeShippingData = shippingData.filter(shipping => shipping.status !== 'đã gửi');
      setShippingCount(activeShippingData.length);
      setActiveShippings(activeShippingData);
      setSentShippingTotal(
        calculateSentShippingTotal(
          shippingData,
          getStartOfMonthDateValue(),
          getTodayDateValue()
        )
      );
    }
  };

  const handleUpdateStatus = async (id, newStatus) => {
    const editedAt = toLocalDbTimestamp();
    const { error } = await supabase
      .from('transactions')
      .update({ status: newStatus, edit: editedAt })
      .eq('id', id);

    if (!error) {
      fetchData();
    } else {
      alert("Lỗi: " + error.message);
    }
  };

  const handleToggleLowStock = async (product) => {
    const newStatus = !product.is_low_stock;
    const { error } = await supabase.from('products').update({ is_low_stock: newStatus }).eq('id', product.id);
    if (!error) fetchData();
  };

  const resetShippingForm = () => {
    setShippingForm({ product_name: '', quantity: '', buyer_id: '', notes: '', image_url: '' });
    setMaterialRows([{ product_id: '', qty: '' }]);
    setMaterialSearch('');
    setShippingImageFile(null);
    setShippingImagePreview(null);
  };

  const openShippingModal = () => {
    resetShippingForm();
    setShowShippingModal(true);
  };

  const addMaterialRow = () => {
    setMaterialRows([...materialRows, { product_id: '', qty: '' }]);
  };

  const updateMaterialRow = (index, field, value) => {
    const newRows = [...materialRows];
    newRows[index][field] = value;
    setMaterialRows(newRows);
  };

  const removeMaterialRow = (index) => {
    if (materialRows.length > 1) {
      setMaterialRows(materialRows.filter((_, i) => i !== index));
    }
  };

  const handleSaveShipping = async (e) => {
    e.preventDefault();
    setIsShippingSaving(true);

    let finalImageUrl = shippingForm.image_url;
    if (shippingImageFile) {
      const uploadedUrl = await uploadImage(shippingImageFile);
      if (uploadedUrl) finalImageUrl = uploadedUrl;
    }

    const materialsData = materialRows.filter(row => row.product_id).map(row => {
      const product = products.find(p => p.id.toString() === row.product_id.toString());
      return {
        product_id: row.product_id,
        product_name: product?.name || '?',
        quantity: row.qty
      };
    });

    const { error } = await supabase.from('transactions').insert([{
      product_name: shippingForm.product_name,
      type: 'shipping',
      quantity: shippingForm.quantity,
      buyer_id: shippingForm.buyer_id || null,
      notes: shippingForm.notes,
      image_url: finalImageUrl,
      materials: materialsData,
      status: 'tiếp nhận',
      date: toLocalDbTimestamp()
    }]);

    if (!error) {
      setShowShippingModal(false);
      resetShippingForm();
      fetchData();
    } else {
      alert('Lỗi: ' + error.message);
    }
    setIsShippingSaving(false);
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
    setIsProcessing(true);
    const type = showModal;
    const qtyText = formData.quantity;
    const prevQty = selectedProduct?.quantity || "";
    const newQty = smartUpdateQuantity(prevQty, qtyText, type === 'import');

    const { error: txError } = await supabase.from('transactions').insert([{
      product_id: selectedProduct?.id,
      type,
      quantity: qtyText,
      prev_quantity: prevQty,
      new_quantity: newQty,
      date: new Date().toISOString(),
      notes: formData.recorder
    }]);

    if (!txError && selectedProduct) {
      await supabase.from('products').update({ quantity: newQty }).eq('id', selectedProduct.id);
      setShowModal(null);
      fetchData();
      setFormData({ quantity: '', recorder: 'của mình' });
      setSelectedProduct(null);
    } else if (txError) {
      alert("Lỗi: " + txError.message);
    }
    setIsProcessing(false);
  };

  const shippingStatusOptions = STATUS_LIST.filter(status => status.id !== 'đã gửi');
  const filteredActiveShippings = activeShippings.filter((shipping) => {
    if (shippingCustomerFilter && shipping.buyer_id?.toString() !== shippingCustomerFilter) {
      return false;
    }

    if (shippingStatusFilter && shipping.status !== shippingStatusFilter) {
      return false;
    }

    return true;
  });

  return (
    <div className="fade-in">
      <div
        className="grid summary-grid-mobile"
        style={{ marginBottom: '3rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
      >
        <div className="card summary-card-mobile" style={{ borderLeft: '4px solid #ef4444' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
            <div className="card-icon" style={{ background: '#fef2f2', padding: '10px', borderRadius: '10px' }}>
              <AlertTriangle color="#ef4444" size={24} />
            </div>
            <span className="card-label" style={{ fontWeight: '600', color: '#b91c1c' }}>Hàng gần hết</span>
          </div>
          <div className="card-number" style={{ fontSize: '2.5rem', fontWeight: '800' }}>{lowStock.length}</div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Sản phẩm cần nhập thêm gấp</p>
        </div>

        <div className="card summary-card-mobile" style={{ borderLeft: '4px solid #8b5cf6' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
            <div className="card-icon" style={{ background: '#f5f3ff', padding: '10px', borderRadius: '10px' }}>
              <Truck color="#8b5cf6" size={24} />
            </div>
            <span className="card-label" style={{ fontWeight: '600', color: '#6d28d9' }}>Hàng đang gửi</span>
          </div>
          <div className="card-number" style={{ fontSize: '2.5rem', fontWeight: '800' }}>{shippingCount}</div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Đơn hàng đang trong quá trình gửi</p>
        </div>

        <div className="card summary-card-mobile" style={{ borderLeft: '4px solid #d946ef' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
            <div className="card-icon" style={{ background: '#fdf4ff', padding: '10px', borderRadius: '10px' }}>
              <CheckCircle color="#d946ef" size={24} />
            </div>
            <span className="card-label" style={{ fontWeight: '600', color: '#a21caf' }}>Tổng đã gửi trong tháng này</span>
          </div>
          <div className="card-number" style={{ fontSize: '2.5rem', fontWeight: '800' }}>
            {formatQuantityTotal(sentShippingTotal)}
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Từ đầu tháng đến hiện tại</p>
        </div>

        <div className="card summary-card-mobile" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
            <div className="card-icon" style={{ background: '#eff6ff', padding: '10px', borderRadius: '10px' }}>
              <Package color="var(--primary)" size={24} />
            </div>
            <span className="card-label" style={{ fontWeight: '600', color: 'var(--primary)' }}>Tổng hàng hóa</span>
          </div>
          <div className="card-number" style={{ fontSize: '2.5rem', fontWeight: '800' }}>{products.length}</div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Mã hàng hiện có trong hệ thống</p>
        </div>

        <div className="card summary-card-mobile desktop-only" style={{ borderLeft: '4px solid #10b981' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
            <div className="card-icon" style={{ background: '#ecfdf5', padding: '10px', borderRadius: '10px' }}>
              <Tag color="#10b981" size={24} />
            </div>
            <span className="card-label" style={{ fontWeight: '600', color: '#047857' }}>Danh mục</span>
          </div>
          <div className="card-number" style={{ fontSize: '2.5rem', fontWeight: '800' }}>
            {new Set(products.flatMap(p => p.tags || [])).size}
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Các loại nhãn hàng khác nhau</p>
        </div>
      </div>

      {lowStock.length > 0 && (
        <section style={{ marginBottom: '3rem' }}>
          <div style={{ marginBottom: isLowStockExpanded ? '1.5rem' : '0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#ef4444', margin: 0 }}>
              <AlertTriangle size={24} /> Danh sách hàng gần hết
            </h2>
            <button
              type="button"
              className="btn"
              onClick={() => setIsLowStockExpanded(value => !value)}
              style={{ background: '#fff1f2', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '6px' }}
              aria-expanded={isLowStockExpanded}
            >
              {isLowStockExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              {isLowStockExpanded ? 'Thu gọn' : 'Mở rộng'}
            </button>
          </div>

          {isLowStockExpanded && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
            {lowStock.map(product => (
              <div key={`low-${product.id}`} className="card" style={{ border: '1px solid #fee2e2', background: '#fffafb' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <div style={{ width: '100px', height: '100px', background: '#fef2f2', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
                    {product.image_url && <img
                      src={product.image_url}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: '700', fontSize: '1rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</div>
                    <div style={{ fontSize: '0.875rem', color: '#ef4444', fontWeight: '600', marginBottom: '8px' }}>
                      Số lượng: {product.quantity}
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn" style={{ flex: 1, padding: '6px', background: '#ecfdf5', color: '#059669', fontSize: '0.75rem' }} onClick={() => { setSelectedProduct(product); setShowModal('import'); }}>Nhập</button>
                      <button className="btn" style={{ flex: 1, padding: '6px', background: product.is_low_stock ? '#fee2e2' : '#fffbeb', color: product.is_low_stock ? '#ef4444' : '#92400e', fontSize: '0.75rem' }} onClick={() => handleToggleLowStock(product)}>{product.is_low_stock ? 'Đã nhập' : 'Báo hết'}</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>}
        </section>
      )}

      <section style={{ marginBottom: '3rem' }}>
          <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#8b5cf6', margin: 0 }}>
              <Truck size={24} /> Danh sách hàng đang xử lý (Gửi)
            </h2>
            <button type="button" className="btn btn-primary" onClick={openShippingModal}>
              <Plus size={18} style={{ marginRight: '8px' }} /> Tạo đơn gửi mới
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <div className="card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 240px', minHeight: '45px', margin: 0 }}>
              <select
                value={shippingCustomerFilter}
                onChange={(e) => setShippingCustomerFilter(e.target.value)}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-main)', outline: 'none', cursor: 'pointer', width: '100%', padding: 0 }}
              >
                <option value="">Lọc khách hàng</option>
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
              {shippingCustomerFilter && (
                <X size={16} onClick={() => setShippingCustomerFilter('')} style={{ cursor: 'pointer', color: '#ef4444' }} />
              )}
            </div>

            <div className="card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 220px', minHeight: '45px', margin: 0 }}>
              <select
                value={shippingStatusFilter}
                onChange={(e) => setShippingStatusFilter(e.target.value)}
                style={{ border: 'none', background: 'transparent', color: 'var(--text-main)', outline: 'none', cursor: 'pointer', width: '100%', padding: 0 }}
              >
                <option value="">Lọc trạng thái</option>
                {shippingStatusOptions.map(status => (
                  <option key={status.id} value={status.id}>{status.label}</option>
                ))}
              </select>
              {shippingStatusFilter && (
                <X size={16} onClick={() => setShippingStatusFilter('')} style={{ cursor: 'pointer', color: '#ef4444' }} />
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
            {filteredActiveShippings.map(s => (
              <div key={`ship-${s.id}`} className="card" style={{ border: '1px solid #ddd6fe', background: '#fcfaff' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <div style={{ width: '100px', height: '100px', background: '#f5f3ff', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
                    {s.image_url && <img
                      src={s.image_url}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div
                        style={{
                          fontWeight: '700',
                          fontSize: '1rem',
                          lineHeight: 1.35,
                          wordBreak: 'break-word',
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                      >
                        {s.product_name}
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#8b5cf6', flexShrink: 0 }}>#{s.id}</span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {s.customers?.name || '—'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap', gap: '4px' }}>
                      {(() => {
                        const currentStatus = STATUS_LIST.find(st => st.id === s.status) || STATUS_LIST[0];
                        return (
                          <div style={{ position: 'relative', flex: 1 }}>
                            <select
                              value={s.status}
                              onChange={(e) => handleUpdateStatus(s.id, e.target.value)}
                              style={{
                                appearance: 'none',
                                fontSize: '0.7rem',
                                padding: '4px 12px',
                                paddingRight: '20px',
                                borderRadius: '20px',
                                border: `1px solid ${currentStatus.color}40`,
                                background: currentStatus.bg,
                                color: currentStatus.color,
                                fontWeight: '700',
                                cursor: 'pointer',
                                width: 'auto',
                                transition: 'all 0.2s'
                              }}
                            >
                              {STATUS_LIST.map(st => (
                                <option key={st.id} value={st.id} style={{ color: 'var(--text-main)', background: 'white' }}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                            <div style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', fontSize: '10px', color: currentStatus.color }}>
                              ▼
                            </div>
                          </div>
                        );
                      })()}
                      <span style={{ fontSize: '0.875rem', fontWeight: '800', color: 'var(--primary)', marginLeft: '8px' }}>{s.quantity}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredActiveShippings.length === 0 && (
            <div className="card" style={{ marginTop: '1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              Không có hàng gửi phù hợp với bộ lọc hiện tại.
            </div>
          )}
      </section>

      {showShippingModal && createPortal(
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '600px' }} onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowShippingModal(false)}><X size={20} /></button>
            <h2 style={{ marginBottom: '1.5rem' }}>Tạo đơn gửi sản phẩm hoàn chỉnh</h2>

            <form onSubmit={handleSaveShipping}>
              <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '1.5rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label>Ảnh sản phẩm</label>
                  <div
                    onClick={() => document.getElementById('overview-shipping-image').click()}
                    style={{ width: '140px', height: '140px', border: '2px dashed var(--border)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: '#f8fafc', overflow: 'hidden' }}
                  >
                    {shippingImagePreview ? (
                      <img src={shippingImagePreview} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ textAlign: 'center' }}><Camera size={24} color="var(--text-muted)" /><div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Chụp ảnh</div></div>
                    )}
                  </div>
                  <input id="overview-shipping-image" type="file" accept="image/*" style={{ display: 'none' }} onChange={e => {
                    const file = e.target.files[0];
                    if (file) { setShippingImageFile(file); setShippingImagePreview(URL.createObjectURL(file)); }
                  }} />
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'center' }}>Tự động nén về &lt; 100KB</p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label>Tên sản phẩm gửi đi</label>
                    <input required type="text" placeholder="Tên bộ quần áo, đơn hàng..." value={shippingForm.product_name} onChange={e => setShippingForm({ ...shippingForm, product_name: e.target.value })} />
                  </div>
                  <div className="grid grid-2" style={{ gap: '10px' }}>
                    <div>
                      <label>Số lượng gửi</label>
                      <input required type="text" placeholder="VD: 100 bộ..." value={shippingForm.quantity} onChange={e => setShippingForm({ ...shippingForm, quantity: e.target.value })} />
                    </div>
                    <div>
                      <label>Khách hàng (Người nhận)</label>
                      <select required value={shippingForm.buyer_id} onChange={e => setShippingForm({ ...shippingForm, buyer_id: e.target.value })}>
                        <option value="">Chọn khách hàng...</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label>Ghi chú vận đơn</label>
                    <textarea rows="2" placeholder="Quy cách đóng gói, vận chuyển..." value={shippingForm.notes} onChange={e => setShippingForm({ ...shippingForm, notes: e.target.value })} style={{ height: '60px' }} />
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', gap: '10px' }}>
                <button type="button" className="btn" style={{ flex: 1, background: '#f1f5f9' }} onClick={() => setShowShippingModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={isShippingSaving}>{isShippingSaving ? 'Đang xử lý...' : 'Xác nhận tạo vận đơn'}</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {showModal && createPortal(
        <div className="modal-overlay">
          <div className="modal-container" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowModal(null)}><X size={20} /></button>
            <h2 style={{ marginBottom: '1.5rem' }}>
              {showModal === 'import' ? `Nhập hàng: ${selectedProduct?.name}` : `Xuất hàng: ${selectedProduct?.name}`}
            </h2>

            <form onSubmit={handleTransaction}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.875rem', fontWeight: '500' }}>Số lượng {showModal === 'import' ? 'nhập' : 'xuất'} (Text)</label>
                  <input type="text" placeholder="VD: 2 cuộn..." required value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.875rem', fontWeight: '500' }}>Người {showModal === 'import' ? 'nhập' : 'xuất'}</label>
                  <input type="text" value={formData.recorder} onChange={e => setFormData({ ...formData, recorder: e.target.value })} placeholder="Chọn hoặc nhập tên..." />
                  <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                    {['của mình', 'bà tám'].map(name => (
                      <button key={name} type="button" onClick={() => setFormData({ ...formData, recorder: name })} style={{ padding: '4px 12px', fontSize: '0.75rem', borderRadius: '20px', border: '1px solid var(--border)', background: formData.recorder === name ? 'var(--primary)' : 'white', color: formData.recorder === name ? 'white' : 'var(--text-main)', cursor: 'pointer' }}>
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '2rem', display: 'flex', gap: '10px' }}>
                <button type="button" className="btn" style={{ flex: 1, background: '#f1f5f9' }} onClick={() => setShowModal(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={isProcessing}>{isProcessing ? 'Đang xử lý...' : 'Xác nhận'}</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default Overview;
