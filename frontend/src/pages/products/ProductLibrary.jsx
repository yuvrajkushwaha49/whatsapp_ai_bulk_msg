import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import '../../styles/products.css';

export default function ProductLibrary() {
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Modals state
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    price: '',
    currency: 'INR',
    categoryId: '',
    stockStatus: 'in_stock',
    imageUrl: '',
    description: '',
    whatsappMessageText: ''
  });

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadCategories();
    loadProducts();
  }, []);

  const loadCategories = async () => {
    try {
      const res = await api.get('/products/categories');
      if (res.data?.success && res.data?.data) {
        setCategories(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load categories', err);
    }
  };

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await api.get('/products');
      if (res.data?.success && res.data?.data) {
        setProducts(res.data.data);
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.response?.data?.message || 'Failed to load products'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateProduct = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: '',
      price: '',
      currency: 'INR',
      categoryId: categories.length > 0 ? categories[0].id : '',
      stockStatus: 'in_stock',
      imageUrl: '',
      description: '',
      whatsappMessageText: ''
    });
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (prod) => {
    setEditingProduct(prod);
    setProductForm({
      name: prod.name || '',
      sku: prod.sku || '',
      price: prod.price || '',
      currency: prod.currency || 'INR',
      categoryId: prod.category_id || '',
      stockStatus: prod.stock_status || 'in_stock',
      imageUrl: prod.image_url || '',
      description: prod.description || '',
      whatsappMessageText: prod.whatsapp_message_text || ''
    });
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      setFeedback({ type: 'danger', message: 'Product name is required.' });
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await api.put(`/products/${editingProduct.hashId || editingProduct.id}`, productForm);
        setFeedback({ type: 'success', message: 'Product updated successfully!' });
      } else {
        await api.post('/products', productForm);
        setFeedback({ type: 'success', message: 'New product added to catalog!' });
      }
      setShowProductModal(false);
      loadProducts();
      loadCategories();
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.response?.data?.message || 'Failed to save product.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleShown = async (prod) => {
    const nextStatus = prod.stock_status === 'out_of_stock' ? 'in_stock' : 'out_of_stock';
    try {
      await api.put(`/products/${prod.hashId || prod.id}`, {
        name: prod.name,
        sku: prod.sku || '',
        price: prod.price || '',
        currency: prod.currency || 'INR',
        categoryId: prod.category_id || '',
        stockStatus: nextStatus,
        imageUrl: prod.image_url || '',
        description: prod.description || '',
        whatsappMessageText: prod.whatsapp_message_text || ''
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, stock_status: nextStatus } : p))
      );
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.response?.data?.message || 'Failed to update product visibility.'
      });
    }
  };

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Are you sure you want to delete "${prod.name}"?`)) return;

    try {
      await api.delete(`/products/${prod.hashId || prod.id}`);
      setFeedback({ type: 'success', message: 'Product deleted.' });
      loadProducts();
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.response?.data?.message || 'Failed to delete product.'
      });
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;

    setSaving(true);
    try {
      await api.post('/products/categories', categoryForm);
      setFeedback({ type: 'success', message: 'Category added successfully!' });
      setShowCategoryModal(false);
      setCategoryForm({ name: '', description: '' });
      loadCategories();
      loadProducts();
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.response?.data?.message || 'Failed to create category.'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-fluid py-2">
      {feedback && (
        <div className={`alert alert-${feedback.type} alert-dismissible fade show d-flex align-items-center mb-3`} role="alert">
          <i className={`bi ${feedback.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} me-2 fs-5`}></i>
          <div className="flex-grow-1">{feedback.message}</div>
          <button type="button" className="btn-close" onClick={() => setFeedback(null)}></button>
        </div>
      )}

      <div className="bg-white rounded-4 border p-4 shadow-sm">
        {/* Header */}
        <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap mb-4">
          <div>
            <button
              type="button"
              className="btn btn-sm p-0 border-0 bg-transparent text-muted d-inline-flex align-items-center gap-1 mb-1"
              style={{ fontSize: '12.5px' }}
              onClick={() => navigate('/automations')}
            >
              <i className="bi bi-arrow-left"></i>
              <span>Automations</span>
            </button>
            <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '19px' }}>
              Product library
            </h2>
            <p className="text-muted mb-0" style={{ fontSize: '13.5px' }}>
              Products your automations show customers with a &quot;Product list&quot; step. Change a price here and every automation shows the new one.
            </p>
          </div>

          <button
            type="button"
            className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
            style={{
              backgroundColor: '#22c55e',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13.5px'
            }}
            onClick={handleOpenCreateProduct}
          >
            <i className="bi bi-plus-lg"></i>
            <span>Add product</span>
          </button>
        </div>

        {/* Table */}
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success" role="status"></div>
            <div className="text-muted small mt-2">Loading products...</div>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <i className="bi bi-box-seam fs-1 d-block mb-2 opacity-50"></i>
            <div className="fw-semibold text-dark mb-1">No products yet</div>
            <p className="small mb-3">Add products so your WhatsApp automations can showcase them.</p>
            <button
              type="button"
              className="btn btn-sm text-white fw-semibold px-3"
              style={{ backgroundColor: '#22c55e', borderRadius: '8px' }}
              onClick={handleOpenCreateProduct}
            >
              <i className="bi bi-plus-lg me-1"></i> Add product
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb' }}>
                  <th className="py-3 border-bottom" style={{ width: '64px' }}></th>
                  <th className="fw-bold text-dark py-3 border-bottom">Product</th>
                  <th className="fw-bold text-dark py-3 border-bottom">Category</th>
                  <th className="fw-bold text-dark py-3 border-bottom">Price</th>
                  <th className="fw-bold text-dark py-3 border-bottom">Shown</th>
                  <th className="py-3 border-bottom text-end" style={{ width: '110px' }}></th>
                </tr>
              </thead>
              <tbody>
                {products.map((prod) => {
                  const isShown = prod.stock_status !== 'out_of_stock';
                  return (
                    <tr key={prod.id}>
                      <td className="py-3">
                        <div
                          className="d-flex align-items-center justify-content-center border rounded-3 bg-light overflow-hidden"
                          style={{ width: '40px', height: '40px' }}
                        >
                          {prod.image_url ? (
                            <img
                              src={prod.image_url}
                              alt={prod.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <i className="bi bi-image text-muted" style={{ fontSize: '18px' }}></i>
                          )}
                        </div>
                      </td>

                      <td className="py-3">
                        <div className="fw-medium text-dark">{prod.name}</div>
                        {prod.description && (
                          <div className="text-muted" style={{ fontSize: '12px' }}>
                            {prod.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3 text-dark">{prod.category_name || '—'}</td>

                      <td className="py-3 text-dark">
                        {prod.price !== null && prod.price !== undefined && prod.price !== ''
                          ? Number(prod.price)
                          : '—'}
                      </td>

                      <td className="py-3">
                        <button
                          type="button"
                          className="badge border-0 fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: isShown ? '#22c55e' : '#9ca3af',
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '11.5px',
                            cursor: 'pointer'
                          }}
                          title="Click to toggle visibility"
                          onClick={() => handleToggleShown(prod)}
                        >
                          {isShown ? 'Shown' : 'Hidden'}
                        </button>
                      </td>

                      <td className="py-3 text-end">
                        <div className="d-inline-flex align-items-center gap-3">
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            onClick={() => handleOpenEditProduct(prod)}
                            title="Edit product"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                            onClick={() => handleDeleteProduct(prod)}
                            title="Delete product"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {showProductModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow rounded-4 overflow-hidden">
              <form onSubmit={handleSaveProduct}>
                <div className="modal-header border-bottom px-4 bg-light">
                  <div className="d-flex align-items-center gap-2">
                    <div className="bg-success text-white p-2 rounded-3 fs-5 d-flex align-items-center justify-content-center" style={{ width: '38px', height: '38px' }}>
                      <i className="bi bi-box-seam"></i>
                    </div>
                    <div>
                      <h5 className="modal-title fw-bold text-dark mb-0">
                        {editingProduct ? 'Edit Product' : 'Add New Product'}
                      </h5>
                      <small className="text-muted">Enter product specifications and WhatsApp share copy</small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowProductModal(false)}
                  ></button>
                </div>

                <div className="modal-body px-4 py-3">
                  <div className="row g-3">
                    <div className="col-12 col-md-8">
                      <label className="form-label fw-semibold">Product Name <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Premium Cotton T-Shirt"
                        required
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                      />
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold">SKU / Code</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. TSH-001"
                        value={productForm.sku}
                        onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                      />
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold">Price</label>
                      <div className="input-group">
                        <select
                          className="form-select"
                          style={{ maxWidth: '85px' }}
                          value={productForm.currency}
                          onChange={(e) => setProductForm({ ...productForm, currency: e.target.value })}
                        >
                          <option value="INR">₹ INR</option>
                          <option value="USD">$ USD</option>
                          <option value="EUR">€ EUR</option>
                          <option value="AED">AED</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          className="form-control"
                          placeholder="0.00"
                          value={productForm.price}
                          onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="col-12 col-md-4">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label fw-semibold mb-0">Category</label>
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-success text-decoration-none"
                          onClick={() => setShowCategoryModal(true)}
                        >
                          + New
                        </button>
                      </div>
                      <select
                        className="form-select"
                        value={productForm.categoryId}
                        onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold">Visibility</label>
                      <select
                        className="form-select"
                        value={productForm.stockStatus}
                        onChange={(e) => setProductForm({ ...productForm, stockStatus: e.target.value })}
                      >
                        <option value="in_stock">Shown</option>
                        <option value="out_of_stock">Hidden</option>
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold">Image URL</label>
                      <input
                        type="url"
                        className="form-control"
                        placeholder="https://example.com/product-image.jpg"
                        value={productForm.imageUrl}
                        onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })}
                      />
                      <small className="text-muted">Publicly accessible image link to send in WhatsApp messages.</small>
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold">Product Description</label>
                      <textarea
                        className="form-control"
                        rows="3"
                        placeholder="Key features, specifications, and warranty details..."
                        value={productForm.description}
                        onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                      ></textarea>
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold">
                        <i className="bi bi-whatsapp text-success me-1"></i> WhatsApp Message Share Text
                      </label>
                      <textarea
                        className="form-control"
                        rows="2"
                        placeholder="Custom promotional text when this product is shared with a customer in WhatsApp chats or automations..."
                        value={productForm.whatsappMessageText}
                        onChange={(e) => setProductForm({ ...productForm, whatsappMessageText: e.target.value })}
                      ></textarea>
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-top px-4 bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowProductModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn text-white fw-semibold px-4"
                    style={{ backgroundColor: '#22c55e' }}
                    disabled={saving}
                  >
                    {saving ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2"></span>
                        Saving...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-lg me-1"></i>
                        {editingProduct ? 'Update Product' : 'Add Product'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {showCategoryModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 1060 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow rounded-4 overflow-hidden">
              <form onSubmit={handleSaveCategory}>
                <div className="modal-header border-bottom px-4 bg-light">
                  <div className="d-flex align-items-center gap-2">
                    <div className="bg-success text-white p-2 rounded-3 fs-5 d-flex align-items-center justify-content-center" style={{ width: '38px', height: '38px' }}>
                      <i className="bi bi-folder-plus"></i>
                    </div>
                    <div>
                      <h5 className="modal-title fw-bold text-dark mb-0">Add Category</h5>
                      <small className="text-muted">Create product category for catalogue segmentation</small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowCategoryModal(false)}
                  ></button>
                </div>

                <div className="modal-body px-4 py-3">
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Category Name <span className="text-danger">*</span></label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Healthcare Products"
                      required
                      value={categoryForm.name}
                      onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Description</label>
                    <textarea
                      className="form-control"
                      rows="3"
                      placeholder="Brief note about products in this category..."
                      value={categoryForm.description}
                      onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                    ></textarea>
                  </div>
                </div>

                <div className="modal-footer border-top px-4 bg-light">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowCategoryModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn text-white fw-semibold px-4"
                    style={{ backgroundColor: '#22c55e' }}
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Create Category'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
