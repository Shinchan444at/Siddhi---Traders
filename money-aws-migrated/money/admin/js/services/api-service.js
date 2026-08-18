/**
 * AWS API service compatibility layer. No Firebase SDK.
 */
import {
  getAllDocs, getDocById, addDocument, updateDocument, deleteDocument,
  queryByField, batchUpdateDocuments, setDocument, subscribeToDocument,
  subscribeToCollection
} from '../../../js/api-service.js';

export { getAllDocs, getDocById, addDocument, updateDocument, deleteDocument,
  queryByField, batchUpdateDocuments, setDocument, subscribeToDocument,
  subscribeToCollection };
