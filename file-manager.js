const blessed = require('blessed');
const fs = require('fs');
const path = require('path');
const os = require('os');

class FileManager {
  constructor() {
    this.currentPath = [process.cwd(), os.homedir()];
    this.selectedPane = 0;
    this.files = [[], []];
    this.selectedIndex = [0, 0];
    this.copySource = null; // { paneIndex, fileIndex, isDirectory, name, path }
    
    this.initScreen();
    this.createLayout();
    this.loadDirectory(0);
    this.loadDirectory(1);
    this.render();
    
    this.screen.key(['escape', 'q', 'C-c'], () => {
      process.exit(0);
    });
    
    this.screen.key(['tab'], () => {
      this.selectedPane = 1 - this.selectedPane;
      this.updateSelection();
      this.render();
    });
    
    this.screen.key(['up', 'k'], () => {
      this.moveSelection(-1);
    });
    
    this.screen.key(['down', 'j'], () => {
      this.moveSelection(1);
    });
    
    this.screen.key(['enter'], () => {
      this.enterDirectory();
    });
    
    this.screen.key(['backspace', 'left'], () => {
      this.goUp();
    });
    
    this.screen.key(['right'], () => {
      this.enterDirectory();
    });
    
    this.screen.key(['r'], () => {
      this.refresh();
    });
    
    this.screen.key(['c'], () => {
      this.copy();
    });
    
    this.screen.key(['m'], () => {
      this.move();
    });
    
    this.screen.key(['d'], () => {
      this.delete();
    });
    
    this.screen.key(['p'], () => {
      this.paste();
    });
    
    this.screen.render();
  }
  
  initScreen() {
    this.screen = blessed.screen({
      smartCSR: true,
      title: 'Dual Pane File Manager'
    });
  }
  
  createLayout() {
    this.container = blessed.box({
      width: '100%',
      height: '100%',
      layout: 'grid'
    });
    
    this.leftPane = this.createPane(0, 'left');
    this.rightPane = this.createPane(1, 'right');
    
    this.screen.append(this.container);
    this.container.append(this.leftPane);
    this.container.append(this.rightPane);
  }
  
  createPane(index, name) {
    const pane = blessed.box({
      top: 0,
      left: index === 0 ? '0%' : '50%',
      width: '50%',
      height: '100%',
      border: { type: 'line' },
      style: {
        border: { fg: 'blue' },
        selected: { bg: 'blue', fg: 'white' }
      }
    });
    
    const title = blessed.box({
      top: 0,
      left: 0,
      width: '100%',
      height: 1,
      content: name.toUpperCase(),
      style: { bg: 'blue', fg: 'white' }
    });
    
    const list = blessed.list({
      top: 1,
      left: 0,
      width: '100%',
      height: '100%-1',
      keys: true,
      mouse: true,
      style: {
        selected: { bg: 'blue', fg: 'white' },
        item: { fg: 'white' }
      }
    });
    
    pane.append(title);
    pane.append(list);
    
    return pane;
  }
  
  getList(paneIndex) {
    return paneIndex === 0 ? this.leftPane.children[1] : this.rightPane.children[1];
  }
  
  getTitle(paneIndex) {
    return paneIndex === 0 ? this.leftPane.children[0] : this.rightPane.children[0];
  }
  
  formatSize(size) {
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB';
    if (size < 1024 * 1024 * 1024) return (size / (1024 * 1024)).toFixed(1) + ' MB';
    return (size / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
  }
  
  formatDate(date) {
    const d = new Date(date);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  
  loadDirectory(paneIndex) {
    try {
      const entries = fs.readdirSync(this.currentPath[paneIndex], { withFileTypes: true });
      
      let items = [];
      
      const dirs = entries.filter(e => e.isDirectory()).map(e => ({
        name: e.name,
        isDirectory: true,
        size: 0,
        mtime: fs.statSync(path.join(this.currentPath[paneIndex], e.name)).mtime
      }));
      
      const files = entries.filter(e => !e.isDirectory()).map(e => {
        const stat = fs.statSync(path.join(this.currentPath[paneIndex], e.name));
        return {
          name: e.name,
          isDirectory: false,
          size: stat.size,
          mtime: stat.mtime
        };
      });
      
      items = [...dirs, ...files];
      this.files[paneIndex] = items;
      this.selectedIndex[paneIndex] = 0;
      
      this.updateList(paneIndex);
    } catch (err) {
      this.files[paneIndex] = [];
      this.updateList(paneIndex);
    }
  }
  
  updateList(paneIndex) {
    const list = this.getList(paneIndex);
    const items = this.files[paneIndex].map(f => {
      const size = f.isDirectory ? '<DIR>' : this.formatSize(f.size);
      const date = this.formatDate(f.mtime);
      const prefix = f.isDirectory ? '📦 ' : '📄 ';
      return {
        name: prefix + f.name.padEnd(30) + size.padStart(12) + date,
        f: f
      };
    });
    
    list.setItems(items);
    this.getTitle(paneIndex).setContent((paneIndex === 0 ? 'LEFT' : 'RIGHT') + ': ' + this.currentPath[paneIndex]);
  }
  
  updateSelection() {
    const leftList = this.getList(0);
    const rightList = this.getList(1);
    
    leftList.style.selected = this.selectedPane === 0 ? 
      { bg: 'blue', fg: 'white' } : { bg: 'black', fg: 'gray' };
    rightList.style.selected = this.selectedPane === 1 ? 
      { bg: 'blue', fg: 'white' } : { bg: 'black', fg: 'gray' };
    
    const currentList = this.getList(this.selectedPane);
    currentList.select(this.selectedIndex[this.selectedPane]);
  }
  
  moveSelection(direction) {
    const items = this.files[this.selectedPane];
    if (items.length === 0) return;
    
    this.selectedIndex[this.selectedPane] += direction;
    
    if (this.selectedIndex[this.selectedPane] < 0) {
      this.selectedIndex[this.selectedPane] = 0;
    }
    if (this.selectedIndex[this.selectedPane] >= items.length) {
      this.selectedIndex[this.selectedPane] = items.length - 1;
    }
    
    this.updateSelection();
    this.render();
  }
  
  enterDirectory() {
    const items = this.files[this.selectedPane];
    if (items.length === 0) return;
    
    const selected = items[this.selectedIndex[this.selectedPane]];
    if (!selected || !selected.isDirectory) return;
    
    const newPath = path.join(this.currentPath[this.selectedPane], selected.name);
    this.currentPath[this.selectedPane] = newPath;
    this.loadDirectory(this.selectedPane);
    this.render();
  }
  
  goUp() {
    const parent = path.dirname(this.currentPath[this.selectedPane]);
    if (parent !== this.currentPath[this.selectedPane]) {
      this.currentPath[this.selectedPane] = parent;
      this.loadDirectory(this.selectedPane);
      this.render();
    }
  }
  
  copy() {
    const paneIndex = this.selectedPane;
    const fileIndex = this.selectedIndex[paneIndex];
    const items = this.files[paneIndex];
    
    if (items.length === 0 || fileIndex >= items.length) return;
    
    const selected = items[fileIndex];
    this.copySource = {
      paneIndex,
      fileIndex,
      isDirectory: selected.isDirectory,
      name: selected.name,
      path: path.join(this.currentPath[paneIndex], selected.name)
    };
    // Show notification
    this.showMessage(`Copied: ${selected.name}`);
  }
  
  move() {
    const paneIndex = this.selectedPane;
    const fileIndex = this.selectedIndex[paneIndex];
    const items = this.files[paneIndex];
    
    if (items.length === 0 || fileIndex >= items.length) return;
    
    const selected = items[fileIndex];
    this.copySource = {
      paneIndex,
      fileIndex,
      isDirectory: selected.isDirectory,
      name: selected.name,
      path: path.join(this.currentPath[paneIndex], selected.name),
      isMove: true
    };
    this.showMessage(`Moved (mark for cut): ${selected.name}`);
  }
  
  delete() {
    const paneIndex = this.selectedPane;
    const fileIndex = this.selectedIndex[paneIndex];
    const items = this.files[paneIndex];
    
    if (items.length === 0 || fileIndex >= items.length) return;
    
    const selected = items[fileIndex];
    const fullPath = path.join(this.currentPath[paneIndex], selected.name);
    
    try {
      if (selected.isDirectory) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      } else {
        fs.unlinkSync(fullPath);
      }
      this.loadDirectory(paneIndex);
      this.showMessage(`Deleted: ${selected.name}`);
    } catch (err) {
      this.showMessage(`Error deleting ${selected.name}: ${err.message}`);
    }
    this.render();
  }
  
  paste() {
    if (!this.copySource) {
      this.showMessage('Nothing to paste');
      return;
    }
    
    const destPane = this.selectedPane;
    const destPath = this.currentPath[destPane];
    const destFullPath = path.join(destPath, this.copySource.name);
    
    try {
      if (this.copySource.isDirectory) {
        if (this.copySource.isMove) {
          fs.renameSync(this.copySource.path, destFullPath);
          this.showMessage(`Moved directory: ${this.copySource.name}`);
        } else {
          fs.cpSync(this.copySource.path, destFullPath, { recursive: true });
          this.showMessage(`Copied directory: ${this.copySource.name}`);
        }
      } else {
        if (this.copySource.isMove) {
          fs.renameSync(this.copySource.path, destFullPath);
          this.showMessage(`Moved file: ${this.copySource.name}`);
        } else {
          fs.copyFileSync(this.copySource.path, destFullPath);
          this.showMessage(`Copied file: ${this.copySource.name}`);
        }
      }
      
      // Refresh both panes to show changes
      this.loadDirectory(this.copySource.paneIndex);
      this.loadDirectory(destPane);
      
      // Clear copy source
      this.copySource = null;
    } catch (err) {
      this.showMessage(`Error pasting: ${err.message}`);
    }
    this.render();
  }
  
  showMessage(text) {
    // Create a temporary message box
    const message = blessed.box({
      top: 'center',
      left: 'center',
      width: 'shrink',
      height: 'shrink',
      content: text,
      border: { type: 'line' },
      style: {
        border: { fg: 'yellow' },
        bg: 'black',
        fg: 'yellow'
      }
    });
    
    this.screen.append(message);
    this.screen.render();
    
    // Remove message after 2 seconds
    setTimeout(() => {
      if (this.screen && message.parent) {
        message.destroy();
        this.screen.render();
      }
    }, 2000);
  }
  
  refresh() {
    this.loadDirectory(0);
    this.loadDirectory(1);
    this.render();
  }
  
  render() {
    this.updateSelection();
    this.screen.render();
  }
}

new FileManager();
